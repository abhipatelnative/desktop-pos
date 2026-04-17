/**
 * POS Routes
 * 
 * API routes for the Point of Sale system.
 * Phase 2: Restaurant Management & POS Login
 * 
 * All routes (except PIN validation) require Bearer token authentication.
 */

import { Router } from 'express';
import { authenticate, verifyIpMiddleware } from '../middlewares';
import {
    // Restaurant Management
    getRestaurants,
    getRestaurantById,
    createRestaurant,
    updateRestaurant,
    deleteRestaurant,

    // POS Login & Users
    getPOSUsers,
    createPOSUser,
    updatePOSUser,
    posLogin,
    captainLogin,
    validatePIN,
    validateSyncCode,
    verifyManagerPIN,
    getUserRestaurants,
    searchUsers,
    createSystemUser,
    updateSystemUser,
    getCaptainsAndWaiters,
    // IP Change OTP
    requestIpChangeOTP,
    verifyIpChangeOTP,
} from '../controllers/posController';

import {
    // Kitchen Management
    getKitchen,
    upsertKitchen,

    // Kitchen Departments
    getKitchenDepartments,
    getKitchenDepartmentById,
    createKitchenDepartment,
    updateKitchenDepartment,
    deleteKitchenDepartment,
    linkDepartmentPrinter,
    unlinkDepartmentPrinter,

    // Printers
    getPrinters,
    getPrinterById,
    createPrinter,
    updatePrinter,
    deletePrinter,
    testPrinter,
} from '../controllers/kitchenPrinterController';

import {
    // Areas
    getAreas,
    getAreaById,
    createArea,
    updateArea,
    deleteArea,

    // Sections
    getSections,
    getSectionById,
    createSection,
    updateSection,
    deleteSection,

    // Tables
    getTables,
    getTablesHierarchy,
    getTableById,
    createTable,
    updateTable,
    deleteTable,
} from '../controllers/tablesController';

import {
    // Menu Categories
    getMenuCategories,
    getMenuCategoryById,
    createMenuCategory,
    updateMenuCategory,
    deleteMenuCategory,

    // Menu Items
    getMenuItems,
    getMenuItemById,
    createMenuItem,
    updateMenuItem,
    deleteMenuItem,

    // Item Variants
    getItemVariants,
    createItemVariant,
    updateItemVariant,
    deleteItemVariant,

    // Item Addons
    getItemAddons,
    getItemAddonById,
    createItemAddon,
    updateItemAddon,
    deleteItemAddon,

    // Item Addon Mapping
    linkItemAddon,
    unlinkItemAddon,

    // Image Upload
    uploadMenuItemImage,
    uploadMenuCategoryImage,

    // Open Item
    getOpenItem,

    // Bulk Operations
    bulkUpdateDepartmentAssignments,
} from '../controllers/menuController';

import { uploadSingle } from '../middlewares/uploadMiddleware';

import {
    // Print Templates
    getPrintTemplates,
    getPrintTemplateById,
    getDefaultTemplate,
    createPrintTemplate,
    updatePrintTemplate,
    deletePrintTemplate,
    setDefaultTemplate,
    duplicateTemplate,
} from '../controllers/printTemplateController';
import { importPetPoojaCSV } from '../controllers/petpoojaImportController';
import {
    getTablesForPrinter,
    assignTablesToPrinter,
    getTablesWithPrinterStatus,
    removeAllTablesFromPrinter,
} from '../controllers/tablePrinterController';
import {
    startZipImport,
    getImportJobStatus,
    getActiveImportJobs,
    uploadFile
} from '../controllers/importController';
import { uploadImportFile } from '../middlewares/importUploadMiddleware';
import { csvUpload } from '../services/uploadMiddleware';

const router = Router();

// ============================================
// RESTAURANT ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants', authenticate, getRestaurants);
router.get('/restaurants/:id', authenticate, getRestaurantById);
router.post('/restaurants', authenticate, createRestaurant);
router.put('/restaurants/:id', authenticate, updateRestaurant);
router.delete('/restaurants/:id', authenticate, deleteRestaurant);

// ============================================
// POS USER ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants/:restaurantId/pos-users', authenticate, getPOSUsers);
router.post('/restaurants/:restaurantId/pos-users', authenticate, createPOSUser);
router.put('/pos-users/:id', authenticate, updatePOSUser);
router.get('/users/search', authenticate, searchUsers);
router.post('/users/create', authenticate, createSystemUser);
router.put('/users/:userId', authenticate, updateSystemUser);

// ============================================
// POS CONTEXT ROUTES (REFACTORED)
// ============================================
// IMPORTANT: These are NO LONGER login endpoints!
// Authentication happens in frontend/Flutter using Supabase SDK.
// These endpoints load user context (roles, restaurants, permissions) for authenticated users.
router.post('/login', posLogin);
// Captain Login - public endpoint (no auth required, but only CAPTAIN role allowed)
router.post('/captain-login', captainLogin);
// POS Context - REQUIRES authentication (JWT in Authorization header)
router.post('/pos-context', authenticate, posLogin);
// Captain Context - REQUIRES authentication (JWT in Authorization header)
router.post('/captain-context', authenticate, captainLogin);
// PIN validation - requires auth (user must be logged in first)
router.post('/restaurants/:restaurantId/validate-pin', authenticate, validatePIN);
// Sync code validation - requires auth (for POS_ADMIN users)
router.post('/validate-sync-code', authenticate, validateSyncCode);
// Manager PIN verification - for authorization actions like canceling items
router.post('/restaurants/:restaurantId/verify-manager-pin', authenticate, verifyManagerPIN);
// IP Change OTP - public endpoints (auth handled differently for recovery)
router.post('/request-ip-change-otp', requestIpChangeOTP);
router.post('/verify-ip-change-otp', verifyIpChangeOTP);
// Get user's restaurants - requires auth
router.get('/users/:userId/restaurants', authenticate, getUserRestaurants);

// ============================================
// CAPTAINS & WAITERS ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants/:restaurantId/captains-waiters', authenticate, getCaptainsAndWaiters);

// ============================================
// KITCHEN ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants/:restaurantId/kitchen', authenticate, getKitchen);
router.post('/restaurants/:restaurantId/kitchen', authenticate, upsertKitchen);
router.put('/restaurants/:restaurantId/kitchen', authenticate, upsertKitchen);

// ============================================
// KITCHEN DEPARTMENTS ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants/:restaurantId/kitchen-departments', authenticate, getKitchenDepartments);
router.get('/kitchen-departments/:id', authenticate, getKitchenDepartmentById);
router.post('/restaurants/:restaurantId/kitchen-departments', authenticate, createKitchenDepartment);
router.put('/kitchen-departments/:id', authenticate, updateKitchenDepartment);
router.delete('/kitchen-departments/:id', authenticate, deleteKitchenDepartment);
router.post('/kitchen-departments/:departmentId/printers', authenticate, linkDepartmentPrinter);
router.delete('/kitchen-departments/:departmentId/printers/:printerId', authenticate, unlinkDepartmentPrinter);

// ============================================
// PRINTERS ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants/:restaurantId/printers', authenticate, getPrinters);
router.get('/printers/:id', authenticate, getPrinterById);
router.post('/restaurants/:restaurantId/printers', authenticate, createPrinter);
router.put('/printers/:id', authenticate, updatePrinter);
router.delete('/printers/:id', authenticate, deletePrinter);
router.post('/printers/:id/test', authenticate, testPrinter);

// Table-Printer assignments
router.get('/printers/:printerId/tables', authenticate, getTablesForPrinter);
router.post('/printers/:printerId/tables', authenticate, assignTablesToPrinter);
router.delete('/printers/:printerId/tables', authenticate, removeAllTablesFromPrinter);
router.get('/restaurants/:restaurantId/tables/printer-status', authenticate, getTablesWithPrinterStatus);

// ============================================
// AREAS ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants/:restaurantId/areas', authenticate, getAreas);
router.get('/areas/:id', authenticate, getAreaById);
router.post('/restaurants/:restaurantId/areas', authenticate, createArea);
router.put('/areas/:id', authenticate, updateArea);
router.delete('/areas/:id', authenticate, deleteArea);

// ============================================
// SECTIONS ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants/:restaurantId/areas/:areaId/sections', authenticate, getSections);
router.get('/restaurants/:restaurantId/sections', authenticate, getSections); // Alternative: get all sections for restaurant
router.get('/sections/:id', authenticate, getSectionById);
router.post('/restaurants/:restaurantId/areas/:areaId/sections', authenticate, createSection);
router.put('/sections/:id', authenticate, updateSection);
router.delete('/sections/:id', authenticate, deleteSection);

// ============================================
// TABLES ROUTES (Protected - requires auth + IP check)
// ============================================
router.get('/restaurants/:restaurantId/tables', authenticate, verifyIpMiddleware, getTables);
router.get('/restaurants/:restaurantId/tables/hierarchy', authenticate, verifyIpMiddleware, getTablesHierarchy);
router.get('/tables/:id', authenticate, getTableById);
router.post('/restaurants/:restaurantId/areas/:areaId/sections/:sectionId/tables', authenticate, createTable);
router.put('/tables/:id', authenticate, updateTable);
router.delete('/tables/:id', authenticate, deleteTable);

// ============================================
// MENU CATEGORIES ROUTES (Protected - requires auth + IP check on GET)
// ============================================
router.get('/restaurants/:restaurantId/menu-categories', authenticate, verifyIpMiddleware, getMenuCategories);
router.get('/menu-categories/:id', authenticate, getMenuCategoryById);
router.post('/restaurants/:restaurantId/menu-categories', authenticate, createMenuCategory);
router.put('/menu-categories/:id', authenticate, updateMenuCategory);
router.delete('/menu-categories/:id', authenticate, deleteMenuCategory);

// ============================================
// MENU ITEMS ROUTES (Protected - requires auth + IP check on GET)
// ============================================
router.get('/restaurants/:restaurantId/menu-items', authenticate, verifyIpMiddleware, getMenuItems);
router.get('/restaurants/:restaurantId/open-item', authenticate, getOpenItem);
router.get('/menu-items/:id', authenticate, getMenuItemById);
router.post('/restaurants/:restaurantId/menu-items', authenticate, createMenuItem);
router.put('/menu-items/:id', authenticate, updateMenuItem);
router.post('/restaurants/:restaurantId/menu-items/bulk-update-departments', authenticate, bulkUpdateDepartmentAssignments);
router.delete('/menu-items/:id', authenticate, deleteMenuItem);

// ============================================
// ITEM VARIANTS ROUTES (Protected - requires auth)
// ============================================
router.get('/menu-items/:itemId/variants', authenticate, getItemVariants);
router.post('/menu-items/:itemId/variants', authenticate, createItemVariant);
router.put('/item-variants/:id', authenticate, updateItemVariant);
router.delete('/item-variants/:id', authenticate, deleteItemVariant);

// ============================================
// ITEM ADDONS ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants/:restaurantId/addons', authenticate, getItemAddons);
router.get('/addons/:id', authenticate, getItemAddonById);
router.post('/restaurants/:restaurantId/addons', authenticate, createItemAddon);
router.put('/addons/:id', authenticate, updateItemAddon);
router.delete('/addons/:id', authenticate, deleteItemAddon);

// ============================================
// ITEM ADDON MAPPING ROUTES (Protected - requires auth)
// ============================================
router.post('/menu-items/:itemId/addons', authenticate, linkItemAddon);
router.delete('/menu-items/:itemId/addons/:addonId', authenticate, unlinkItemAddon);

// ============================================
// MENU IMAGE UPLOAD ROUTES (Protected - requires auth)
// ============================================
router.post('/restaurants/:restaurantId/menu-items/upload-image', authenticate, uploadSingle, uploadMenuItemImage);
router.post('/restaurants/:restaurantId/menu-categories/upload-image', authenticate, uploadSingle, uploadMenuCategoryImage);

// ============================================
// PRINT TEMPLATES ROUTES (Protected - requires auth)
// ============================================
router.get('/restaurants/:restaurantId/print-templates', authenticate, getPrintTemplates);
router.get('/restaurants/:restaurantId/print-templates/default/:templateType', authenticate, getDefaultTemplate);
router.get('/print-templates/:id', authenticate, getPrintTemplateById);
router.post('/restaurants/:restaurantId/print-templates', authenticate, createPrintTemplate);
router.put('/print-templates/:id', authenticate, updatePrintTemplate);
router.delete('/print-templates/:id', authenticate, deletePrintTemplate);
router.post('/print-templates/:id/set-default', authenticate, setDefaultTemplate);
router.post('/print-templates/:id/duplicate', authenticate, duplicateTemplate);

// ============================================
// DATA IMPORT ROUTES (Protected - requires auth)
// ============================================
router.post('/restaurants/:restaurantId/import/petpooja', authenticate, csvUpload, importPetPoojaCSV);
router.post('/restaurants/:restaurantId/import/zip', authenticate, startZipImport);
router.get('/import/job/:jobId', authenticate, getImportJobStatus);
router.get('/restaurants/:restaurantId/import/active-jobs', authenticate, getActiveImportJobs);
router.post('/import/upload', uploadImportFile, uploadFile);

export default router;
