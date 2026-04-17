/**
 * Inventory Routes
 *
 * API routes for the Inventory module.
 */

import { Router } from 'express';
import { authenticate } from '../middlewares';
import * as inventoryController from '../controllers/inventoryController';

const router = Router();

router.use(authenticate);

// Units
router.get('/restaurants/:restaurantId/units', inventoryController.getUnits);
router.post('/restaurants/:restaurantId/units', inventoryController.createUnit);
router.put('/restaurants/:restaurantId/units/:unitId', inventoryController.updateUnit);
router.delete('/restaurants/:restaurantId/units/:unitId', inventoryController.deleteUnit);

// Suppliers
router.get('/restaurants/:restaurantId/suppliers', inventoryController.getSuppliers);
router.post('/restaurants/:restaurantId/suppliers', inventoryController.createSupplier);
router.put('/restaurants/:restaurantId/suppliers/:supplierId', inventoryController.updateSupplier);
router.delete('/restaurants/:restaurantId/suppliers/:supplierId', inventoryController.deleteSupplier);
router.post('/restaurants/:restaurantId/suppliers/import', inventoryController.importSuppliers);

// Raw Materials
router.get('/restaurants/:restaurantId/raw-materials', inventoryController.getRawMaterials);
router.post('/restaurants/:restaurantId/raw-materials', inventoryController.createRawMaterial);
router.put('/restaurants/:restaurantId/raw-materials/:rawMaterialId', inventoryController.updateRawMaterial);
router.delete('/restaurants/:restaurantId/raw-materials/:rawMaterialId', inventoryController.deleteRawMaterial);
router.post('/restaurants/:restaurantId/raw-materials/import', inventoryController.importRawMaterials);
router.get('/restaurants/:restaurantId/raw-materials/:rawMaterialId/statement', inventoryController.getRawMaterialStatement);

// Recipes
router.get('/restaurants/:restaurantId/recipes', inventoryController.getRecipes);
router.post('/restaurants/:restaurantId/recipes', inventoryController.createRecipe);
router.put('/restaurants/:restaurantId/recipes/:recipeId', inventoryController.updateRecipe);
router.delete('/restaurants/:restaurantId/recipes/:recipeId', inventoryController.deleteRecipe);

// Purchases
router.get('/restaurants/:restaurantId/purchases', inventoryController.getPurchases);
router.get('/restaurants/:restaurantId/purchases/:purchaseId', inventoryController.getPurchaseById);
router.post('/restaurants/:restaurantId/purchases', inventoryController.createPurchase);
router.put('/restaurants/:restaurantId/purchases/:purchaseId', inventoryController.updatePurchase);
router.delete('/restaurants/:restaurantId/purchases/:purchaseId', inventoryController.deletePurchase);

// Stock
router.get('/restaurants/:restaurantId/stock', inventoryController.getStock);
router.get('/restaurants/:restaurantId/stock/assignments', inventoryController.getStockAssignments);
router.post('/restaurants/:restaurantId/stock/add', inventoryController.addStock);
router.post('/restaurants/:restaurantId/stock/assign', inventoryController.assignStock);
router.get('/restaurants/:restaurantId/stock/low', inventoryController.getLowStock);
router.get('/restaurants/:restaurantId/dashboard', inventoryController.getInventoryDashboard);

// Reports
router.get('/restaurants/:restaurantId/reports/low-stock', inventoryController.getLowStockReport);
router.get('/restaurants/:restaurantId/reports/current-stock', inventoryController.getCurrentStockReport);
router.get('/restaurants/:restaurantId/reports/stock-summary', inventoryController.getStockSummaryReport);
router.get('/restaurants/:restaurantId/reports/purchase', inventoryController.getPurchaseReport);
router.get('/restaurants/:restaurantId/reports/stock-assignments', inventoryController.getStockAssignmentReport);
router.get('/restaurants/:restaurantId/reports/raw-materials', inventoryController.getRawMaterialWiseReport);

export default router;
