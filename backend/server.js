
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { testConnection } = require('./config/db');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
    res.send('EquipTrack Backend is running!');
});

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'EquipTrack API is working!'
    });
});

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        await testConnection();

        app.listen(PORT, () => {
            console.log(`EquipTrack server running on port ${PORT}`);
        });

    } catch (error) {
        console.error('Server startup failed.');
        process.exit(1);
    }
}

startServer();
