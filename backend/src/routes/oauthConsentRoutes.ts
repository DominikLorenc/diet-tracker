import { Router } from 'express';
import { approveOAuthRequest, denyOAuthRequest, getOAuthRequest } from '../controllers/oauthConsentController';
import { authMiddleware, requireCookieAuth } from '../middleware/authMiddleware';

const router = Router();

// Cookie-only: an api token must never approve a connection, or a read-only token
// could mint itself a new token with write access (privilege escalation).
router.use(authMiddleware, requireCookieAuth);

router.get('/requests/:id', getOAuthRequest);
router.post('/requests/:id/approve', approveOAuthRequest);
router.post('/requests/:id/deny', denyOAuthRequest);

export default router;
