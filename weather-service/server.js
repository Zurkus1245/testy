/**
 * Сервис прогноза погоды по городам
 * Получает прогноз погоды через Open-Meteo API с кэшированием в Redis
 */

const express = require('express');
const axios = require('axios');
const redis = require('redis');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

// Настройка Redis (используем in-memory кэш если Redis недоступен)
let redisClient;
let useMemoryCache = false;
const memoryCache = new Map();

const initRedis = async () => {
    try {
        redisClient = redis.createClient({
            host: 'localhost',
            port: 6379,
            retry_strategy: (options) => {
                if (options.error && options.error.code === 'ECONNREFUSED') {
                    console.log('Redis недоступен, используется in-memory кэш');
                    useMemoryCache = true;
                    return new Error('Redis connection refused');
                }
                if (options.total_retry_time > 1000 * 60 * 60) {
                    return new Error('Retry time exhausted');
                }
                if (options.attempt > 10) {
                    return undefined;
                }
                return Math.min(options.attempt * 100, 3000);
            }
        });

        redisClient.on('error', (err) => {
            if (!useMemoryCache) {
                console.log('Redis недоступен, используется in-memory кэш');
                useMemoryCache = true;
            }
        });

        redisClient.on('connect', () => {
            console.log('Подключен к Redis');
            useMemoryCache = false;
        });

        await redisClient.connect();
    } catch (error) {
        console.log('Не удалось подключиться к Redis, используется in-memory кэш');
        useMemoryCache = true;
    }
};

// Инициализация Redis
initRedis();

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Кэширование
class CacheService {
    async get(key) {
        if (useMemoryCache) {
            const item = memoryCache.get(key);
            if (item && item.expires > Date.now()) {
                return item.data;
            }
            memoryCache.delete(key);
            return null;
        }

        try {
            const data = await redisClient.get(key);
            return data ? JSON.parse(data) : null;
        } catch (error) {
            console.error('Ошибка получения из Redis:', error);
            return null;
        }
    }

    async set(key, data, ttlSeconds = 900) { // 15 минут по умолчанию
        if (useMemoryCache) {
            memoryCache.set(key, {
                data,
                expires: Date.now() + (ttlSeconds * 1000)
            });
            return;
        }

        try {
            await redisClient.setEx(key, ttlSeconds, JSON.stringify(data));
        } catch (error) {
            console.error('Ошибка сохранения в Redis:', error);
        }
    }
}

const cache = new CacheService();

// API для получения координат города
async function getCityCoordinates(cityName) {
    try {
        const response = await axios.get(`https://geocoding-api.open-meteo.com/v1/search`, {
            params: {
                name: cityName,
                count: 1,
                language: 'ru'
            }
        });

        if (response.data.results && response.data.results.length > 0) {
            const city = response.data.results[0];
            return {
                name: city.name,
                country: city.country,
                latitude: city.latitude,
                longitude: city.longitude
            };
        }

        throw new Error('Город не найден');
    } catch (error) {
        console.error('Ошибка получения координат:', error);
        throw error;
    }
}

// API для получения прогноза погоды
async function getWeatherForecast(latitude, longitude) {
    try {
        const response = await axios.get(`https://api.open-meteo.com/v1/forecast`, {
            params: {
                latitude: latitude,
                longitude: longitude,
                hourly: 'temperature_2m',
                timezone: 'auto'
            }
        });

        return response.data;
    } catch (error) {
        console.error('Ошибка получения прогноза погоды:', error);
        throw error;
    }
}

// Главная страница
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API для получения погоды по городу
app.get('/weather', async (req, res) => {
    try {
        const { city } = req.query;

        if (!city) {
            return res.status(400).json({ error: 'Не указан параметр city' });
        }

        const cacheKey = `weather:${city.toLowerCase()}`;
        
        // Проверяем кэш
        const cachedData = await cache.get(cacheKey);
        if (cachedData) {
            console.log(`Данные получены из кэша для города: ${city}`);
            return res.json({
                ...cachedData,
                cached: true,
                cacheTime: new Date().toISOString()
            });
        }

        console.log(`Запрос к API для города: ${city}`);

        // Получаем координаты города
        const coordinates = await getCityCoordinates(city);
        
        // Получаем прогноз погоды
        const weatherData = await getWeatherForecast(coordinates.latitude, coordinates.longitude);

        // Обрабатываем данные
        const processedData = {
            city: coordinates.name,
            country: coordinates.country,
            coordinates: {
                latitude: coordinates.latitude,
                longitude: coordinates.longitude
            },
            forecast: weatherData.hourly.time.slice(0, 24).map((time, index) => ({
                time: time,
                temperature: weatherData.hourly.temperature_2m[index]
            })),
            cached: false,
            cacheTime: new Date().toISOString()
        };

        // Сохраняем в кэш на 15 минут
        await cache.set(cacheKey, processedData, 900);

        res.json(processedData);

    } catch (error) {
        console.error('Ошибка получения погоды:', error);
        
        if (error.message === 'Город не найден') {
            return res.status(404).json({ error: 'Город не найден' });
        }
        
        res.status(500).json({ error: 'Ошибка сервера при получении прогноза погоды' });
    }
});

// API для получения информации о кэше
app.get('/cache/info', async (req, res) => {
    try {
        const info = {
            cacheType: useMemoryCache ? 'in-memory' : 'Redis',
            memoryCacheSize: useMemoryCache ? memoryCache.size : null,
            status: useMemoryCache ? 'memory' : 'redis'
        };

        res.json(info);
    } catch (error) {
        res.status(500).json({ error: 'Ошибка получения информации о кэше' });
    }
});

// API для очистки кэша
app.delete('/cache/clear', async (req, res) => {
    try {
        if (useMemoryCache) {
            memoryCache.clear();
            res.json({ message: 'In-memory кэш очищен' });
        } else {
            await redisClient.flushAll();
            res.json({ message: 'Redis кэш очищен' });
        }
    } catch (error) {
        res.status(500).json({ error: 'Ошибка очистки кэша' });
    }
});

// Обработка ошибок
app.use((error, req, res, next) => {
    console.error('Ошибка сервера:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

// Запуск сервера
app.listen(PORT, () => {
    console.log(`🌤️  Сервис прогноза погоды запущен на порту ${PORT}`);
    console.log(`🔗 Главная страница: http://localhost:${PORT}`);
    console.log(`🌍 API погоды: http://localhost:${PORT}/weather?city=Moscow`);
    console.log(`💾 Тип кэша: ${useMemoryCache ? 'In-memory' : 'Redis'}`);
});

module.exports = app;
