require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');

const { testConnection } = require('./config/db');
const { startDueNotificationScheduler } = require('./services/dueNotificationService');

const authRoutes = require('./routes/authRoutes');
const studentRoutes = require('./routes/studentRoutes');
const studentPortalRoutes = require('./routes/studentPortalRoutes');
const staffRoutes = require('./routes/staffRoutes');
const categoriesRoutes = require('./routes/categoriesRoutes');
const equipmentRoutes = require('./routes/equipmentRoutes');
const borrowingRoutes = require('./routes/borrowingRoutes');
const releaseReturnRoutes = require('./routes/releaseReturnRoutes');
const timeLogsRoutes = require('./routes/timeLogsRoutes');
const maintenanceRoutes = require('./routes/maintenanceRoutes');
const paymentsRoutes = require('./routes/paymentsRoutes');
const notificationsRoutes = require('./routes/notificationsRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');

const app = express();

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/', (req, res) => {
    res.send('EquipTrack Backend is running!');
});

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'EquipTrack API is working!'
    });
});

app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/student', studentPortalRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/borrowing', borrowingRoutes);
app.use('/api/release-return', releaseReturnRoutes);
app.use('/api/time-logs', timeLogsRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/dashboard', dashboardRoutes);

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        await testConnection();

        startDueNotificationScheduler();

        app.listen(PORT, '0.0.0.0', () => {
            console.log(`EquipTrack server running on port ${PORT}`);
        });

    } catch (error) {
        console.error('Server startup failed.');
        process.exit(1);
    }
}

startServer();
