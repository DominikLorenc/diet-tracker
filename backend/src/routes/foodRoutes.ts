import { Router } from 'express';
import { listFavoriteFoodsController, searchFoodsController } from '../controllers/foodController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.use(authMiddleware);

router.get('/search', searchFoodsController);
router.get('/favorites', listFavoriteFoodsController);

export default router;
