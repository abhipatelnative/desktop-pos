import { Request, Response } from 'express';
import { supabase } from '../config/database';
import * as net from 'net';
import * as fs from 'fs';
import * as path from 'path';

export const printerController = {
    // Test print KOT
    testPrintKOT: async (req: Request, res: Response) => {
        try {
            const { printerId } = req.params;

            if (!printerId) {
                return res.status(400).json({
                    success: false,
                    message: 'Printer ID is required'
                });
            }

            // Get printer details
            const { data: printer, error: printerError } = await supabase
                .from('printers')
                .select('*')
                .eq('id', printerId)
                .eq('is_deleted', false)
                .single();

            if (printerError || !printer) {
                return res.status(404).json({
                    success: false,
                    message: 'Printer not found'
                });
            }

            // Check if printer is KOT printer
            if (!printer.is_kot_printer) {
                return res.status(400).json({
                    success: false,
                    message: 'This printer is not configured as a KOT printer'
                });
            }

            // Check if printer is online
            if (!printer.is_online) {
                return res.status(400).json({
                    success: false,
                    message: 'Printer is offline'
                });
            }

            // Print test KOT (handles both thermal and A4 printers)
            const printSuccess = await printTestKOTToPrinter(printer);

            if (printSuccess) {
                // Update last_print_at
                await supabase
                    .from('printers')
                    .update({ last_print_at: new Date().toISOString() })
                    .eq('id', printerId);

                res.json({
                    success: true,
                    message: 'Test KOT printed successfully',
                    data: {
                        printer_id: printerId,
                        printer_name: printer.name,
                        ip_address: printer.ip_address
                    }
                });
            } else {
                res.status(500).json({
                    success: false,
                    message: 'Failed to print test KOT. Check printer connection.'
                });
            }
        } catch (error: any) {
            console.error('❌ Test print error:', error);
            res.status(500).json({
                success: false,
                message: error.message || 'Failed to print test KOT'
            });
        }
    },

    // Sync printers from agent
    syncPrinters: async (req: Request, res: Response) => {
        try {
            const { restaurantId, printers } = req.body;

            console.log('📥 Received sync request:', { restaurantId, printerCount: printers?.length });

            if (!restaurantId || !printers || !Array.isArray(printers)) {
                return res.status(400).json({
                    success: false,
                    message: 'Missing restaurantId or printers array'
                });
            }

            const results = [];

            for (const printer of printers) {
                console.log(`🔍 Checking printer: ${printer.mac_address}`);

                const { data: existing, error: selectError } = await supabase
                    .from('printers')
                    .select('id, name, ip_address')
                    .eq('restaurant_id', restaurantId)
                    .eq('mac_address', printer.mac_address)
                    .maybeSingle();

                if (selectError) {
                    console.error('❌ Select Error:', selectError);
                }

                if (existing) {
                    // Check if IP address changed
                    if (existing.ip_address !== printer.ip_address) {
                        console.log(`🔄 IP changed for ${existing.name}: ${existing.ip_address} → ${printer.ip_address}`);
                        const { error } = await supabase
                            .from('printers')
                            .update({
                                ip_address: printer.ip_address,
                                is_online: true,
                                last_checked_at: new Date().toISOString()
                            })
                            .eq('id', existing.id);

                        if (error) {
                            console.error('❌ Update Error:', error);
                        } else {
                            console.log('✅ Updated successfully');
                            results.push({ action: 'updated', printer: existing.name, oldIp: existing.ip_address, newIp: printer.ip_address });
                        }
                    } else {
                        console.log(`✅ ${existing.name} already exists with same IP - skipping`);
                        results.push({ action: 'skipped', printer: existing.name, reason: 'IP unchanged' });
                    }
                } else {
                    // Insert new printer
                    console.log(`➕ Creating new printer: ${printer.name}`);
                    const { data, error } = await supabase
                        .from('printers')
                        .insert({
                            restaurant_id: restaurantId,
                            name: printer.name,
                            mac_address: printer.mac_address,
                            ip_address: printer.ip_address,
                            printer_type: printer.printer_type,
                            connection_type: 'NETWORK',
                            is_active: true,
                            is_online: true
                        })
                        .select();

                    if (error) {
                        console.error('❌ Insert Error:', error);
                    } else {
                        console.log('✅ Created successfully:', data);
                        results.push({ action: 'created', printer: printer.name });
                    }
                }
            }

            console.log('📤 Sync complete. Results:', results);
            res.json({
                success: true,
                message: `Synced ${printers.length} printers`,
                results
            });
        } catch (error: any) {
            console.error('❌ Controller Error:', error);
            res.status(500).json({
                success: false,
                message: error.message
            });
        }
    },

    // Download printer agent EXE
    downloadAgent: async (req: Request, res: Response) => {
        try {
            // Path to the printer agent EXE file
            // The EXE should be built using: cd printagent && npm run dist
            // It will be in printagent/dist/ directory
            // Use process.cwd() to get the project root directory
            const projectRoot = process.cwd();
            const exePath = path.join(projectRoot, 'printagent', 'dist', 'POS Printer Agent Setup.exe');
            
            // Check if file exists
            if (fs.existsSync(exePath)) {
                const fileName = 'POS-Printer-Agent-Setup.exe';
                
                // Set headers for file download
                res.setHeader('Content-Type', 'application/octet-stream');
                res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
                
                // Get file stats
                const stats = fs.statSync(exePath);
                res.setHeader('Content-Length', stats.size);
                
                // Stream the file
                const fileStream = fs.createReadStream(exePath);
                fileStream.pipe(res);
                
                console.log(`📥 Serving printer agent EXE: ${fileName} (${stats.size} bytes)`);
            } else {
                // If EXE doesn't exist, return helpful message
                res.status(404).json({
                    success: false,
                    message: 'Printer agent installer not found',
                    instructions: [
                        'To build the installer, run the following commands:',
                        '1. cd printagent',
                        '2. npm install',
                        '3. npm run dist',
                        '4. The installer will be created in printagent/dist/ directory'
                    ],
                    expectedPath: exePath
                });
            }
        } catch (error: any) {
            console.error('❌ Download agent error:', error);
            res.status(500).json({
                success: false,
                message: error.message || 'Failed to download printer agent'
            });
        }
    }
};

/**
 * Print test KOT to printer (handles both thermal and A4 printers)
 */
async function printTestKOTToPrinter(printer: any): Promise<boolean> {
    // Check printer type
    if (printer.printer_type === 'THERMAL') {
        return printTestKOTThermal(printer);
    } else {
        // For A4/Inkjet/Laser printers, use plain text
        return printTestKOTPlainText(printer);
    }
}

/**
 * Print test KOT to thermal printer - Compact version
 */
async function printTestKOTThermal(printer: any): Promise<boolean> {
    return new Promise((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(10000);
        socket.setNoDelay(true); // Disable Nagle algorithm for immediate sending

        let dataSent = false;

        socket.on('connect', () => {
            try {
                console.log(`📡 Connected to thermal printer: ${printer.ip_address}:${printer.port || 9100}`);

                const ESC = 0x1B;
                const GS = 0x1D;
                const now = new Date();

                // Generate test KOT number
                const testKOTNumber = `TEST-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-001`;

                // Build compact print data (smaller KOT to save paper)
                // IMPORTANT: Use ASCII encoding for text to ensure printer compatibility
                const buffers = [
                    // Initialize printer
                    Buffer.from([ESC, 0x40]),

                    // Select character code table (PC437 USA) - CRITICAL for text to print
                    Buffer.from([ESC, 0x74, 0x00]),

                    // Header - Center, Bold
                    Buffer.from([ESC, 0x61, 0x01]), // Center align
                    Buffer.from([ESC, 0x45, 0x01]), // Bold ON
                    Buffer.from('*** KOT ***\n', 'ascii'),
                    Buffer.from([ESC, 0x45, 0x00]), // Bold OFF
                    Buffer.from('\n', 'ascii'),

                    // KOT Number - Bold
                    Buffer.from([ESC, 0x45, 0x01]), // Bold ON
                    Buffer.from(`KOT: ${testKOTNumber}\n`, 'ascii'),
                    Buffer.from([ESC, 0x45, 0x00]), // Bold OFF

                    // Left align
                    Buffer.from([ESC, 0x61, 0x00]),

                    // Date & Time (compact) - use ASCII
                    Buffer.from(`${now.toLocaleDateString()} ${now.toLocaleTimeString()}\n`, 'ascii'),
                    Buffer.from('Table: TEST-01\n', 'ascii'),
                    Buffer.from('--------------------------------\n', 'ascii'),

                    // Items Header
                    Buffer.from([ESC, 0x45, 0x01]), // Bold ON
                    Buffer.from('ITEMS:\n', 'ascii'),
                    Buffer.from([ESC, 0x45, 0x00]), // Bold OFF

                    // Sample Item 1 (compact)
                    Buffer.from([ESC, 0x45, 0x01]), // Bold ON
                    Buffer.from('1. Biryani\n', 'ascii'),
                    Buffer.from([ESC, 0x45, 0x00]), // Bold OFF
                    Buffer.from('   Qty: 2\n', 'ascii'),

                    // Sample Item 2 (compact)
                    Buffer.from([ESC, 0x45, 0x01]), // Bold ON
                    Buffer.from('2. Naan\n', 'ascii'),
                    Buffer.from([ESC, 0x45, 0x00]), // Bold OFF
                    Buffer.from('   Qty: 1\n', 'ascii'),

                    // Separator
                    Buffer.from('--------------------------------\n', 'ascii'),

                    // Footer - Center align
                    Buffer.from([ESC, 0x61, 0x01]), // Center
                    Buffer.from('TEST PRINT\n', 'ascii'),
                    Buffer.from('\n\n', 'ascii'),

                    // Cut paper (partial cut)
                    Buffer.from([GS, 0x56, 0x41, 0x00])
                ];

                // Send all data
                const data = Buffer.concat(buffers);
                console.log(`📤 Sending ${data.length} bytes to printer...`);

                const writeSuccess = socket.write(data, (err?: Error | null) => {
                    if (err) {
                        console.error(`❌ Write error: ${err.message}`);
                        socket.destroy();
                        resolve(false);
                    } else {
                        dataSent = true;
                        console.log(`✅ Data sent successfully`);
                    }
                });

                if (!writeSuccess) {
                    // Wait for drain event if buffer is full
                    socket.once('drain', () => {
                        console.log(`✅ Buffer drained`);
                    });
                }

            } catch (error: any) {
                console.error(`❌ Test KOT print error: ${error.message}`);
                socket.destroy();
                resolve(false);
            }
        });

        socket.on('close', () => {
            console.log(`🔌 Socket closed`);
            if (dataSent) {
                console.log(`✅ Test KOT print completed on ${printer.ip_address}`);
                resolve(true);
            } else {
                console.log(`⚠️ Socket closed before data was sent`);
                resolve(false);
            }
        });

        socket.on('error', (error) => {
            console.error(`❌ Connection error: ${error.message}`);
            resolve(false);
        });

        socket.on('timeout', () => {
            console.error(`❌ Connection timeout`);
            socket.destroy();
            resolve(false);
        });

        console.log(`🔌 Connecting to ${printer.ip_address}:${printer.port || 9100}...`);
        socket.connect(printer.port || 9100, printer.ip_address);

        // Fallback: close after data is sent (with delay for printer to process)
        setTimeout(() => {
            if (dataSent && socket.writable) {
                socket.end();
            }
        }, 2000);
    });
}

/**
 * Print test KOT to A4/Inkjet/Laser printer - Plain text format (one page)
 */
async function printTestKOTPlainText(printer: any): Promise<boolean> {
    return new Promise((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(10000);
        socket.setNoDelay(true);

        let dataSent = false;

        socket.on('connect', () => {
            try {
                console.log(`📡 Connected to A4 printer: ${printer.ip_address}:${printer.port || 9100}`);

                const now = new Date();
                const testKOTNumber = `TEST-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-001`;

                // Generate compact plain text KOT (fits on one page)
                let output = '';
                output += '\r\n';
                output += '          KITCHEN ORDER TICKET\r\n';
                output += '==================================================\r\n';
                output += `KOT: ${testKOTNumber}  |  Table: TEST-01\r\n`;
                output += `Date: ${now.toLocaleDateString()}  Time: ${now.toLocaleTimeString()}\r\n`;
                output += 'Type: DINE_IN\r\n';
                output += '--------------------------------------------------\r\n';
                output += 'ITEMS:\r\n';
                output += '--------------------------------------------------\r\n';
                output += '1. Biryani  x2\r\n';
                output += '2. Naan  x1\r\n';
                output += '--------------------------------------------------\r\n';
                output += '       Please prepare this order\r\n';
                output += '==================================================\r\n';
                output += '       TEST PRINT\r\n';
                output += '\r\n';
                // Form feed to eject page (ensures one page print)
                output += '\x0C';

                const data = Buffer.from(output, 'ascii');
                console.log(`📤 Sending ${data.length} bytes to A4 printer...`);

                const writeSuccess = socket.write(data, (err?: Error | null) => {
                    if (err) {
                        console.error(`❌ Write error: ${err.message}`);
                        socket.destroy();
                        resolve(false);
                    } else {
                        dataSent = true;
                        console.log(`✅ Data sent successfully`);
                    }
                });

                if (!writeSuccess) {
                    socket.once('drain', () => {
                        console.log(`✅ Buffer drained`);
                    });
                }

            } catch (error: any) {
                console.error(`❌ Test KOT print error: ${error.message}`);
                socket.destroy();
                resolve(false);
            }
        });

        socket.on('close', () => {
            console.log(`🔌 Socket closed`);
            if (dataSent) {
                console.log(`✅ Test KOT print completed on ${printer.ip_address}`);
                resolve(true);
            } else {
                console.log(`⚠️ Socket closed before data was sent`);
                resolve(false);
            }
        });

        socket.on('error', (error) => {
            console.error(`❌ Connection error: ${error.message}`);
            resolve(false);
        });

        socket.on('timeout', () => {
            console.error(`❌ Connection timeout`);
            socket.destroy();
            resolve(false);
        });

        console.log(`🔌 Connecting to ${printer.ip_address}:${printer.port || 9100}...`);
        socket.connect(printer.port || 9100, printer.ip_address);

        setTimeout(() => {
            if (dataSent && socket.writable) {
                socket.end();
            }
        }, 2000);
    });
}
