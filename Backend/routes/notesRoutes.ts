import { Router } from 'express';
import * as notesController from '../controllers/notesController';

const router = Router();

// Get all notes for a restaurant
router.get('/restaurants/:restaurantId/notes', notesController.getNotes);

// Create a new note
router.post('/restaurants/:restaurantId/notes', notesController.createNote);

// Update a note
router.put('/notes/:id', notesController.updateNote);

// Delete a note
router.delete('/notes/:id', notesController.deleteNote);

export default router;
