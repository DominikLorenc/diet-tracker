import { Router } from 'express';
import {
    createDiaryEntry,
    getDiary,
    getDiarySummary,
    deleteDiaryEntry,
    deleteDiaryItem,
    toggleEatenItem,
    updateQuantityItem,
    copyMealToDiary,
} from '../controllers/diaryController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.use(authMiddleware);

router.post('/', createDiaryEntry);
router.post('/copy-meal', copyMealToDiary);
router.get('/', getDiary);
router.get('/summary', getDiarySummary);
router.patch('/:id/eaten', toggleEatenItem);
router.patch('/:id/quantity', updateQuantityItem);
router.delete('/:id', deleteDiaryEntry);

router.delete('/:id/item', deleteDiaryItem);

export default router;
