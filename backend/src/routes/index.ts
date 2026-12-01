import { Router } from 'express';
import userRoutes from './userRoutes';
import productRoutes from './productRoutes';
import diaryRouter from './diaryRouter';
import recipeRoutes from './recipeRoutes';
import recentSearchesRoute from './recentSearchesRoute';
import measurementsRoute from './measurements';
import favoritesRoutes from './favoritesRoutes';
import userRecipeRoutes from './userRecipeRoutes';
import apiTokenRoutes from './apiTokenRoutes';
import foodRoutes from './foodRoutes';

const router = Router();

router.use('/users', userRoutes);
router.use('/products', productRoutes);
router.use('/diary', diaryRouter);
router.use('/recipes', recipeRoutes);
router.use('/recent-searches', recentSearchesRoute);
router.use('/measurements', measurementsRoute);
router.use('/favorites', favoritesRoutes);
router.use('/user-recipes', userRecipeRoutes);
router.use('/api-tokens', apiTokenRoutes);
router.use('/foods', foodRoutes);

export default router;
