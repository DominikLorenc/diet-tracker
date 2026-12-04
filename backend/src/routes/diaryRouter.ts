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
    previewDiaryBatchController,
    saveDiaryBatchController,
    deleteMeal,
} from '../controllers/diaryController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.use(authMiddleware);

router.post('/', createDiaryEntry);
router.post('/copy-meal', copyMealToDiary);
router.post('/batch/preview', previewDiaryBatchController);
router.post('/batch', saveDiaryBatchController);
router.get('/', getDiary);
router.get('/summary', getDiarySummary);
router.patch('/:id/eaten', toggleEatenItem);
router.patch('/:id/quantity', updateQuantityItem);
router.delete('/meal', deleteMeal);
router.delete('/:id', deleteDiaryEntry);
router.delete('/:id/item', deleteDiaryItem);

export default router;
