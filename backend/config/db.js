const mysql = require('mysql2/promise');
require('dotenv').config();

const useSSL = process.env.DB_SSL === 'true';

const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: Number(process.env.DB_PORT || 3306),

    ssl: useSSL
        ? { rejectUnauthorized: true }
        : undefined,

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 30000
});

async function testConnection() {
    try {
        const [rows] = await db.query(
            'SELECT DATABASE() AS databaseName'
        );

        console.log('MariaDB/MySQL connected successfully!');
        console.log('Database:', rows[0].databaseName);

    } catch (error) {
        console.error('Database connection failed:', error.message);
        throw error;
    }
}

module.exports = { db, testConnection };
