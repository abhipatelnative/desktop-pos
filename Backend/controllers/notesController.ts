/**
 * Notes Controller
 * 
 * Handles CRUD operations for Notes Master.
 */

import { Request, Response } from 'express';
import { supabase } from '../config/database';

/**
 * Get all notes for a restaurant
 */
export const getNotes = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { search, is_active } = req.query;

        let query = supabase
            .from('notes_master')
            .select('*')
            .eq('restaurant_id', restaurantId)
            .order('display_order', { ascending: true })
            .order('created_at', { ascending: false });

        if (search) {
            query = query.ilike('content', `%${search}%`);
        }

        if (is_active !== undefined) {
            query = query.eq('is_active', is_active === 'true');
        }

        const { data, error } = await query;

        if (error) throw error;

        res.json({
            success: true,
            data
        });
    } catch (error: any) {
        console.error('Error fetching notes:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to fetch notes'
        });
    }
};

/**
 * Create a new note
 */
export const createNote = async (req: Request, res: Response) => {
    try {
        const { restaurantId } = req.params;
        const { content, is_active = true, display_order = 0 } = req.body;
        const parsedDisplayOrder = Number(display_order);

        if (!content) {
            return res.status(400).json({
                success: false,
                error: 'Content is required'
            });
        }

        const { data, error } = await supabase
            .from('notes_master')
            .insert([{
                restaurant_id: restaurantId,
                content,
                is_active,
                display_order: Number.isFinite(parsedDisplayOrder) ? parsedDisplayOrder : 0
            }])
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: 'Note created successfully',
            data
        });
    } catch (error: any) {
        console.error('Error creating note:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create note'
        });
    }
};

/**
 * Update a note
 */
export const updateNote = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { content, is_active, display_order } = req.body;

        const updateData: any = { updated_at: new Date().toISOString() };
        if (content !== undefined) updateData.content = content;
        if (is_active !== undefined) updateData.is_active = is_active;
        if (display_order !== undefined) {
            const parsedDisplayOrder = Number(display_order);
            updateData.display_order = Number.isFinite(parsedDisplayOrder) ? parsedDisplayOrder : 0;
        }

        const { data, error } = await supabase
            .from('notes_master')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Note not found'
            });
        }

        res.json({
            success: true,
            message: 'Note updated successfully',
            data
        });
    } catch (error: any) {
        console.error('Error updating note:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update note'
        });
    }
};

/**
 * Delete a note
 */
export const deleteNote = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { error } = await supabase
            .from('notes_master')
            .delete()
            .eq('id', id);

        if (error) throw error;

        res.json({
            success: true,
            message: 'Note deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting note:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete note'
        });
    }
};
