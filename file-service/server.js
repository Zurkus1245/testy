/**
 * Сервис обмена файлами
 * Позволяет загружать файлы и получать временные ссылки на скачивание
 */

const express = require('express');
const multer = require('multer');
const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;

// Настройка multer для загрузки файлов
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadDir = 'uploads';
        fs.ensureDirSync(uploadDir);
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueName = `${uuidv4()}-${file.originalname}`;
        cb(null, uniqueName);
    }
});

const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB лимит
    }
});

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Хранилище информации о файлах
const fileDatabase = new Map();

// Авторизация (простая проверка токена)
const authorize = (req, res, next) => {
    const token = req.headers.authorization;
    if (!token || token !== 'Bearer test-token') {
        return res.status(401).json({ error: 'Требуется авторизация' });
    }
    next();
};

// Автоматическое удаление устаревших файлов
const cleanupOldFiles = () => {
    const now = Date.now();
    const thirtyDays = 30 * 24 * 60 * 60 * 1000; // 30 дней в миллисекундах
    
    for (const [fileId, fileInfo] of fileDatabase.entries()) {
        if (now - fileInfo.lastDownloaded > thirtyDays) {
            // Удаляем файл с диска
            const filePath = path.join('uploads', fileInfo.filename);
            fs.removeSync(filePath);
            
            // Удаляем из базы данных
            fileDatabase.delete(fileId);
            
            console.log(`Удален устаревший файл: ${fileInfo.originalName}`);
        }
    }
};

// Запускаем очистку каждые 24 часа
setInterval(cleanupOldFiles, 24 * 60 * 60 * 1000);

// Статистика файлов
const getFileStats = () => {
    const totalFiles = fileDatabase.size;
    const totalSize = Array.from(fileDatabase.values())
        .reduce((sum, file) => sum + file.size, 0);
    
    return {
        totalFiles,
        totalSize,
        averageSize: totalFiles > 0 ? Math.round(totalSize / totalFiles) : 0
    };
};

// Главная страница
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API для загрузки файла
app.post('/upload', authorize, upload.single('file'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'Файл не был загружен' });
        }

        const fileId = uuidv4();
        const fileInfo = {
            id: fileId,
            originalName: req.file.originalname,
            filename: req.file.filename,
            size: req.file.size,
            mimetype: req.file.mimetype,
            uploadedAt: new Date().toISOString(),
            lastDownloaded: Date.now(),
            downloadCount: 0
        };

        fileDatabase.set(fileId, fileInfo);

        res.json({
            success: true,
            fileId: fileId,
            downloadUrl: `http://localhost:${PORT}/download/${fileId}`,
            fileInfo: {
                originalName: fileInfo.originalName,
                size: fileInfo.size,
                uploadedAt: fileInfo.uploadedAt
            }
        });

    } catch (error) {
        console.error('Ошибка загрузки файла:', error);
        res.status(500).json({ error: 'Ошибка сервера при загрузке файла' });
    }
});

// API для скачивания файла
app.get('/download/:fileId', (req, res) => {
    try {
        const fileId = req.params.fileId;
        const fileInfo = fileDatabase.get(fileId);

        if (!fileInfo) {
            return res.status(404).json({ error: 'Файл не найден' });
        }

        const filePath = path.join('uploads', fileInfo.filename);
        
        if (!fs.existsSync(filePath)) {
            fileDatabase.delete(fileId);
            return res.status(404).json({ error: 'Файл не найден на диске' });
        }

        // Обновляем статистику
        fileInfo.lastDownloaded = Date.now();
        fileInfo.downloadCount++;

        res.download(filePath, fileInfo.originalName, (err) => {
            if (err) {
                console.error('Ошибка скачивания файла:', err);
                res.status(500).json({ error: 'Ошибка скачивания файла' });
            }
        });

    } catch (error) {
        console.error('Ошибка скачивания файла:', error);
        res.status(500).json({ error: 'Ошибка сервера при скачивании файла' });
    }
});

// API для получения статистики
app.get('/stats', authorize, (req, res) => {
    try {
        const stats = getFileStats();
        const files = Array.from(fileDatabase.values()).map(file => ({
            id: file.id,
            originalName: file.originalName,
            size: file.size,
            uploadedAt: file.uploadedAt,
            downloadCount: file.downloadCount
        }));

        res.json({
            stats,
            files
        });
    } catch (error) {
        console.error('Ошибка получения статистики:', error);
        res.status(500).json({ error: 'Ошибка сервера при получении статистики' });
    }
});

// Обработка ошибок
app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'Файл слишком большой (максимум 10MB)' });
        }
    }
    
    console.error('Ошибка сервера:', error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

// Запуск сервера
app.listen(PORT, () => {
    console.log(`🚀 Сервис обмена файлами запущен на порту ${PORT}`);
    console.log(`📁 Загруженные файлы сохраняются в папку: uploads/`);
    console.log(`🔗 Главная страница: http://localhost:${PORT}`);
    console.log(`📊 Статистика: http://localhost:${PORT}/stats`);
    console.log(`🔑 Токен авторизации: Bearer test-token`);
});

module.exports = app;
