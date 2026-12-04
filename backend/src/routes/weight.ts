import { Router } from 'express';
import { upsertWeightEntryController, getWeightEntriesController } from '../controllers/weightController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.use(authMiddleware);

router.post('/', upsertWeightEntryController);
router.get('/', getWeightEntriesController);

export default router;
