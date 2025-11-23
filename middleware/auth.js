import jwt from 'jsonwebtoken';

export const auth = (req, res, next) => {
  try {
    const token = req.headers.authorization.split(' ')[1];
    const decodedToken = jwt.verify(token, process.env.JWT_SECRET);
    req.userData = { userId: decodedToken.id, email: decodedToken.email, role: decodedToken.role };
    req.userId = decodedToken.id; // Add this for controllers that expect req.userId
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Authentication failed' });
  }
};

export const requireAdmin = (req, res, next) => {
  if (req.userData && req.userData.role === 1) {
    next();
  } else {
    res.status(403).json({ message: 'Access denied. Admin role required.' });
  }
};


export const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ message: 'Authentication token missing' });
    }


    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
        if (err) {
            // Check for token expiration specifically
            if (err.name === 'TokenExpiredError') {
                return res.status(403).json({ message: 'Token expired, please log in again.' });
            }
            
            // For other JWT errors
            return res.status(403).json({ message: 'Token verification failed, please log in.' });
        }
        
        req.user = decoded;
        req.userId = decoded.id; // Assuming 'id' is part of the decoded token
        next();
    });
};
