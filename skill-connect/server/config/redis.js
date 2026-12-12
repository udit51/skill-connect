const Redis = require('ioredis');

const memoryStore = new Map();
let usingFallback = false;
let fallbackWarned = false;
let redisClient = null;

const warnFallback = (reason) => {
  usingFallback = true;
  if (!fallbackWarned) {
    fallbackWarned = true;
    console.warn(
      `[Redis] Unavailable (${reason}). Using in-memory Map/TTL fallback; token blacklisting remains active for this process.`
    );
  }
};

const cleanupMemoryEntry = (key) => {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt && Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
};

const initRedis = () => {
  const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

  try {
    const client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      enableOfflineQueue: false,
      retryStrategy: (times) => {
        if (times >= 1) {
          return null;
        }
        return 200;
      },
    });

    client.on('ready', () => {
      usingFallback = false;
      console.log(`[Redis] Connected: ${redisUrl}`);
    });

    client.on('error', (err) => {
      warnFallback(err.message || 'connection error');
    });

    client.on('end', () => {
      if (!usingFallback) {
        warnFallback('connection closed');
      }
    });

    client.connect().catch((err) => {
      warnFallback(err.message || 'initial connect failed');
    });

    redisClient = client;
  } catch (err) {
    warnFallback(err.message || 'initialization failed');
  }
};

initRedis();

const isRedisReady = () =>
  !usingFallback && redisClient && redisClient.status === 'ready';

const setKey = async (key, value, ttlSeconds) => {
  const ttl = Number(ttlSeconds);

  if (isRedisReady()) {
    try {
      if (Number.isFinite(ttl) && ttl > 0) {
        await redisClient.set(key, String(value), 'EX', Math.ceil(ttl));
      } else {
        await redisClient.set(key, String(value));
      }
      return 'OK';
    } catch (err) {
      warnFallback(err.message);
    }
  }

  const expiresAt =
    Number.isFinite(ttl) && ttl > 0 ? Date.now() + ttl * 1000 : null;
  memoryStore.set(key, { value: String(value), expiresAt });

  if (expiresAt) {
    const timer = setTimeout(() => {
      cleanupMemoryEntry(key);
    }, ttl * 1000);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  }

  return 'OK';
};

const getKey = async (key) => {
  if (isRedisReady()) {
    try {
      return await redisClient.get(key);
    } catch (err) {
      warnFallback(err.message);
    }
  }

  return cleanupMemoryEntry(key);
};

const delKey = async (key) => {
  if (isRedisReady()) {
    try {
      return await redisClient.del(key);
    } catch (err) {
      warnFallback(err.message);
    }
  }

  return memoryStore.delete(key) ? 1 : 0;
};

const blacklistToken = async ({ token, jti }, ttlSeconds) => {
  const effectiveTtl = Math.max(1, Math.ceil(Number(ttlSeconds) || 1));
  const ops = [];
  if (jti) {
    ops.push(setKey(`blacklist:jti:${jti}`, '1', effectiveTtl));
  }
  if (token) {
    ops.push(setKey(`blacklist:token:${token}`, '1', effectiveTtl));
  }
  await Promise.all(ops);
};

const isTokenBlacklisted = async ({ token, jti }) => {
  if (jti) {
    const hitByJti = await getKey(`blacklist:jti:${jti}`);
    if (hitByJti !== null) return true;
  }
  if (token) {
    const hitByToken = await getKey(`blacklist:token:${token}`);
    if (hitByToken !== null) return true;
  }
  return false;
};

module.exports = {
  get client() {
    return redisClient;
  },
  isUsingFallback: () => !isRedisReady(),
  setKey,
  getKey,
  delKey,
  blacklistToken,
  isTokenBlacklisted,
};
