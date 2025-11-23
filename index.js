import express from 'express';
import dotenv from 'dotenv';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import bodyParser from 'body-parser';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import Feedback from './models/Feedback.js';
import router from './routers/mainRoutes.js';
import connectDB from './config/DBconnection.js';
import os from 'os';
import cluster from 'cluster';
import osUtils from 'os-utils';
import responseTime from 'response-time';
import timeout from 'connect-timeout';
import mongoose from 'mongoose';

dotenv.config();

// Constants
const PORT = process.env.PORT || 7000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';
const CPU_COUNT = os.cpus().length;

// Initialize Express app
const app = express();

// 1. Security Middleware
app.use(helmet({
  contentSecurityPolicy: isProduction,
  crossOriginEmbedderPolicy: isProduction,
  crossOriginResourcePolicy: { policy: "same-site" },
  dnsPrefetchControl: true,
  frameguard: { action: "deny" },
  hidePoweredBy: true,
  hsts: { maxAge: 63072000, includeSubDomains: true, preload: true },
  ieNoOpen: true,
  noSniff: true,
  permittedCrossDomainPolicies: { permittedPolicies: "none" },
  referrerPolicy: { policy: "same-origin" },
  xssFilter: true
}));

app.disable('x-powered-by');

// 2. Performance Middleware
app.use(compression({
  level: 6,
  threshold: 50000,
  filter: (req, res) => {
    if (req.headers['x-no-compression']) return false;
    return compression.filter(req, res);
  }
}));

app.use(responseTime());

// 3. Request Limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isProduction ? 1000 : 5000, // Different limits for prod/dev
  message: 'Too many requests from this IP, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
  skip: req => req.ip === '127.0.0.1' // Skip for localhost
});

app.use(apiLimiter);

// 4. Body Parsing with limits
app.use(bodyParser.json({ limit: '500kb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '500kb' }));
app.use(cookieParser());
app.use(timeout('50s'));

// 5. CORS Configuration
const allowedOrigins = [
  "http://localhost:3000",   // if you use web
  "http://192.168.1.5:3000",
  'exp://192.168.1.125:8081',
  'http://localhost:5173',
  'https://rentoora.bhishansah.com.np',
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) {
      // Allow requests without origin (React Native, Postman, curl, etc.)
      return callback(null, true);
    }else if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }else {
      console.log('Blocked origin:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true,
  optionsSuccessStatus: 204,
  maxAge: 86400 // 24 hours
}));

// 6. Database Connection with Retry
const connectWithRetry = async () => {
  try {
    await connectDB();
    
    // Optimize mongoose for production
    if (isProduction) {
      mongoose.set('autoIndex', false);
      mongoose.set('bufferCommands', false);
    }
    
    const server = app.listen(PORT, '0.0.0.0', () => {
      const localIP = getLocalIP();
      console.log(`Server running in ${NODE_ENV} mode`);
      console.log(`Primary ${process.pid} is running`);
      console.log(`Listening on:
        - http://localhost:${PORT}
        - http://${localIP}:${PORT}`);
      
      if (cluster.isPrimary && isProduction) {
        console.log(`Forking ${CPU_COUNT} workers`);
        
        // Fork workers
        for (let i = 0; i < CPU_COUNT; i++) {
          cluster.fork();
        }
        
        cluster.on('exit', (worker, code, signal) => {
          console.error(`Worker ${worker.process.pid} died (${signal || code})`);
          if (!worker.exitedAfterDisconnect) {
            console.log('Forking a new worker...');
            cluster.fork();
          }
        });
      }
    });
    
    // Handle server errors
    server.on('error', (err) => {
      console.error('Server error:', err);
      process.exit(1);
    });
    
    // Handle unhandled rejections
    process.on('unhandledRejection', (err) => {
      console.error('Unhandled Rejection:', err);
      server.close(() => process.exit(1));
    });
    
  } catch (err) {
    console.error('Failed to connect to MongoDB - retrying in 5 sec', err);
    setTimeout(connectWithRetry, 5000);
  }
};

// Utility Functions
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const interfaceName in interfaces) {
    for (const address of interfaces[interfaceName]) {
      if (address.family === 'IPv4' && !address.internal) {
        return address.address;
      }
    }
  }
  return 'localhost';
}

// 7. Health Check Endpoint
app.get('/health', async (req, res) => {
  try {
    // Check DB connection
    await mongoose.connection.db.admin().ping();
    
    const healthcheck = {
      status: 'UP',
      uptime: process.uptime(),
      timestamp: Date.now(),
      database: 'Connected',
      system: {
        cpu: osUtils.loadavg(1),
        memory: {
          free: osUtils.freemem(),
          total: osUtils.totalmem(),
          used: osUtils.totalmem() - osUtils.freemem(),
          percentage: (1 - osUtils.freememPercentage()).toFixed(2)
        },
        uptime: os.uptime()
      },
      process: {
        pid: process.pid,
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
        uptime: process.uptime()
      },
      cluster: cluster.isPrimary ? 'Primary' : `Worker ${process.pid}`
    };
    
    res.status(200).json(healthcheck);
  } catch (err) {
    res.status(503).json({
      status: 'DOWN',
      error: err.message,
      database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'
    });
  }
});

// 7. Static Files - Serve uploaded PDFs
app.use('/uploads', express.static('uploads', {
  maxAge: '7d',
  etag: true,
  lastModified: true,
}));

// 8. API Routes
app.use('/api', router);

// 9. Feedback Routes
const feedbackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: 'Too many feedback submissions from this IP, please try again later',
  skip: req => req.ip === '127.0.0.1'
});

app.post('/feedback/checkFeedback', feedbackLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    
    const existingFeedback = await Feedback.findOne({ email }).lean();
    res.status(200).json({ exists: !!existingFeedback });
  } catch (error) {
    res.status(500).json({ 
      message: 'Server error', 
      error: isProduction ? null : error.message 
    });
  }
});

app.post('/feedback/sendFeedback', feedbackLimiter, async (req, res) => {
  try {
    const { name, email, message } = req.body;
    const newFeedback = new Feedback({ name, email, message });
    
    await newFeedback.save();
    res.status(201).json({ message: 'Feedback submitted successfully!' });
  } catch (error) {
    res.status(500).json({ 
      message: 'Failed to submit feedback', 
      error: isProduction ? null : error.message 
    });
  }
});

// 10. Error Handling Middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  
  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ 
      error: 'Validation Error',
      details: err.errors 
    });
  }
  
  if (err.name === 'RateLimitError') {
    return res.status(429).json({ 
      error: 'Too Many Requests',
      message: err.message 
    });
  }
  
  res.status(500).json({ 
    error: 'Internal Server Error',
    message: isProduction ? 'Something went wrong!' : err.message
  });
});

// 11. 404 Handler
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Not Found',
    message: `The requested resource ${req.originalUrl} was not found`
  });
});

// 12. Graceful Shutdown
const gracefulShutdown = async (signal) => {
  console.log(`${signal} received. Shutting down gracefully...`);
  const server = app.listen(PORT, () => {
    console.log(`Server Stoped running on Port ${PORT}`);
  });
  
  try {
    await mongoose.connection.close();
    
    server.close(() => {
      console.log('HTTP server closed');
      process.exit(0);
    });
    
    // Force shutdown if not closed in time
    setTimeout(() => {
      console.error('Forcing shutdown...');
      process.exit(1);
    }, 50000);
    
  } catch (err) {
    console.error('Error during shutdown:', err);
    process.exit(1);
  }
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// 13. Start the server
if (isProduction) {
  connectWithRetry();
} else {
 const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running in ${NODE_ENV} mode on port ${PORT}`);
}).on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use`);
    process.exit(1);
  } else {
    console.error('Server error:', err);
    process.exit(1);
  }
});
  
  process.on('unhandledRejection', (err) => {
    console.error('Unhandled Rejection:', err);
    server.close(() => process.exit(1));
  });
}

export default app;