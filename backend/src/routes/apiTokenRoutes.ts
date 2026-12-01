import { Router } from 'express';
import { createApiToken, listApiTokens, revokeApiToken } from '../controllers/apiTokenController';
import { authMiddleware, requireCookieAuth } from '../middleware/authMiddleware';

const router = Router();

// Token management is cookie-only: a token must never mint, list or revoke tokens.
router.use(authMiddleware, requireCookieAuth);

router.post('/', createApiToken);
router.get('/', listApiTokens);
router.delete('/:id', revokeApiToken);

export default router;
