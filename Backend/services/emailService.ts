/**
 * Email Service
 * 
 * Business logic for email operations.
 * This service handles all email-related functionality.
 */

import nodemailer, { Transporter } from 'nodemailer';
import { supabase } from '../config/database';

// Types
export interface LeadData {
    name: string;
    email: string;
    contact: string;
    whatsappNumber?: string;
    address?: string;
    preferredMethod: string;
    properties: PropertyData[];
    purposeOfBooking?: string;
}

export interface PropertyData {
    name: string;
    checkInDate?: string;
}

export interface CompanyConfig {
    smtp_host: string;
    smtp_port: string;
    smtp_username: string;
    smtp_password: string;
    smtp_from_email: string;
    company_email: string;
    company_name?: string;
    [key: string]: string | undefined;
}

export interface EmailResult {
    success: boolean;
    messageId: string;
}

class EmailService {
    private transporter: Transporter | null = null;

    /**
     * Get company configuration from database
     */
    async getCompanyConfig(): Promise<CompanyConfig> {
        try {
            const { data, error } = await supabase
                .from('company_configuration')
                .select('setting_key, setting_value')
                .in('setting_key', ['smtp_host', 'smtp_password', 'smtp_from_email', 'smtp_port', 'smtp_username', 'company_email'])
                .eq('is_active', true);

            if (error) {
                console.error('Database error:', error);
                throw new Error(`Database error: ${error.message}`);
            }

            const config: Record<string, string> = {};

            if (data && data.length > 0) {
                data.forEach((item: { setting_key: string; setting_value: string }) => {
                    if (item.setting_key && item.setting_value) {
                        config[item.setting_key] = item.setting_value;
                    }
                });
            }

            const fallbackConfig: CompanyConfig = {
                smtp_host: process.env.SMTP_HOST || 'smtp.gmail.com',
                smtp_port: process.env.SMTP_PORT || '587',
                smtp_username: process.env.SMTP_USER || process.env.SMTP_ADMIN_EMAIL || '',
                smtp_password: process.env.SMTP_PASS || 'your-gmail-app-password',
                smtp_from_email: process.env.SMTP_USER || process.env.SMTP_ADMIN_EMAIL || '',
                company_email: process.env.SMTP_ADMIN_EMAIL || 'info@meadowdejalsa.com'
            };

            Object.keys(fallbackConfig).forEach(key => {
                if (!config[key]) {
                    config[key] = fallbackConfig[key as keyof CompanyConfig] || '';
                }
            });

            const requiredSettings = ['smtp_host', 'smtp_username', 'smtp_password', 'smtp_from_email', 'company_email'];
            const missingSettings = requiredSettings.filter(setting => !config[setting] || config[setting].includes('your-'));

            if (missingSettings.length > 0) {
                throw new Error(`Missing or invalid email settings: ${missingSettings.join(', ')}`);
            }

            return config as unknown as CompanyConfig;
        } catch (error) {
            console.error('Error fetching company config:', error);
            throw error;
        }
    }

    /**
     * Initialize the email transporter
     */
    async initializeTransporter(): Promise<Transporter> {
        const config = await this.getCompanyConfig();

        const smtpConfig = {
            host: config.smtp_host,
            port: parseInt(config.smtp_port) || 587,
            auth: {
                user: config.smtp_username,
                pass: config.smtp_password,
            },
        };

        this.transporter = nodemailer.createTransport(smtpConfig);

        try {
            await this.transporter.verify();
            console.log('SMTP connection verified successfully');
        } catch (error) {
            console.error('SMTP verification failed:', error);
            throw new Error(`SMTP connection failed: ${(error as Error).message}`);
        }

        return this.transporter;
    }

    /**
     * Send booking notification email
     */
    async sendBookingNotification(leadData: LeadData): Promise<EmailResult> {
        try {
            const config = await this.getCompanyConfig();
            await this.initializeTransporter();

            const propertiesText = leadData.properties
                .map(p => `- ${p.name} (Check-in: ${p.checkInDate || 'Not specified'})`)
                .join('\n');

            const emailHtml = this.generateBookingEmailHtml(leadData, config, propertiesText);

            const fromEmail = config.smtp_from_email;
            const toEmail = config.company_email;

            if (!toEmail) {
                throw new Error('No recipient email configured');
            }

            const mailOptions = {
                from: `"MEADODEJALSA SYSTEM" <${fromEmail}>`,
                to: toEmail,
                subject: `🏨 New Booking Request from ${leadData.name}`,
                html: emailHtml,
            };

            if (!this.transporter) {
                throw new Error('Email transporter not initialized');
            }

            const result = await this.transporter.sendMail(mailOptions);
            console.log('Email sent successfully:', result.messageId);
            return { success: true, messageId: result.messageId };

        } catch (error) {
            console.error('Error sending email:', error);
            throw error;
        }
    }

    /**
     * Generate HTML for booking email
     */
    private generateBookingEmailHtml(leadData: LeadData, config: CompanyConfig, propertiesText: string): string {
        return `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: linear-gradient(135deg, #065f46, #047857); color: white; padding: 30px; text-align: center;">
                    <h1 style="margin: 0; font-size: 28px;">New Booking Request</h1>
                    <p style="margin: 10px 0 0 0; opacity: 0.9;">From ${config.company_name || 'Meadow De Jalsa'}</p>
                </div>
                
                <div style="padding: 30px; background: #f9fafb;">
                    <h2 style="color: #065f46; margin-bottom: 20px;">Customer Details</h2>
                    <table style="width: 100%; border-collapse: collapse;">
                        <tr>
                            <td style="padding: 8px 0; font-weight: bold; color: #374151;">Name:</td>
                            <td style="padding: 8px 0; color: #6b7280;">${leadData.name}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; font-weight: bold; color: #374151;">Email:</td>
                            <td style="padding: 8px 0; color: #6b7280;">${leadData.email}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; font-weight: bold; color: #374151;">Contact:</td>
                            <td style="padding: 8px 0; color: #6b7280;">${leadData.contact}</td>
                        </tr>
                        ${leadData.whatsappNumber ? `
                        <tr>
                            <td style="padding: 8px 0; font-weight: bold; color: #374151;">WhatsApp:</td>
                            <td style="padding: 8px 0; color: #6b7280;">${leadData.whatsappNumber}</td>
                        </tr>
                        ` : ''}
                        <tr>
                            <td style="padding: 8px 0; font-weight: bold; color: #374151;">Preferred Contact:</td>
                            <td style="padding: 8px 0; color: #6b7280;">${leadData.preferredMethod}</td>
                        </tr>
                        ${leadData.address ? `
                        <tr>
                            <td style="padding: 8px 0; font-weight: bold; color: #374151;">Address:</td>
                            <td style="padding: 8px 0; color: #6b7280;">${leadData.address}</td>
                        </tr>
                        ` : ''}
                    </table>

                    <h2 style="color: #065f46; margin: 30px 0 20px 0;">Property Details</h2>
                    <div style="background: white; padding: 20px; border-radius: 8px; border-left: 4px solid #10b981;">
                        <pre style="font-family: Arial, sans-serif; margin: 0; white-space: pre-wrap; color: #374151;">${propertiesText}</pre>
                    </div>

                    ${leadData.purposeOfBooking ? `
                    <h2 style="color: #065f46; margin: 30px 0 20px 0;">Purpose of Booking</h2>
                    <div style="background: white; padding: 20px; border-radius: 8px;">
                        <p style="margin: 0; color: #374151;">${leadData.purposeOfBooking}</p>
                    </div>
                    ` : ''}

                    <div style="margin-top: 30px; padding: 20px; background: #ecfdf5; border-radius: 8px; text-align: center;">
                        <p style="margin: 0; color: #065f46; font-weight: bold;">Please respond to this booking request promptly!</p>
                        <p style="margin: 10px 0 0 0; color: #6b7280; font-size: 14px;">This email was sent automatically from your booking system.</p>
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Send discount OTP email to admin
     */
    async sendDiscountOTPEmail(params: {
        recipientEmail: string;
        recipientName: string;
        otp: string;
        restaurantName: string;
        requestedBy: string;
        reason: string;
        discountType: 'COUPON' | 'CUSTOM';
    }): Promise<EmailResult> {
        try {
            const config = await this.getCompanyConfig();
            await this.initializeTransporter();

            const discountTypeLabel = params.discountType === 'COUPON' ? 'Coupon Code' : 'Custom';

            const emailHtml = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <div style="background: linear-gradient(135deg, #7c3aed, #6d28d9); color: white; padding: 30px; text-align: center;">
                        <h1 style="margin: 0; font-size: 28px;">🔐 Discount Approval OTP</h1>
                        <p style="margin: 10px 0 0 0; opacity: 0.9;">${params.restaurantName}</p>
                    </div>
                    
                    <div style="padding: 30px; background: #f9fafb;">
                        <div style="background: white; padding: 30px; border-radius: 12px; text-align: center; margin-bottom: 20px;">
                            <p style="color: #6b7280; margin: 0 0 15px 0;">Your One-Time Password (OTP) is:</p>
                            <div style="background: linear-gradient(135deg, #7c3aed, #6d28d9); color: white; font-size: 36px; font-weight: bold; letter-spacing: 8px; padding: 20px 30px; border-radius: 8px; display: inline-block;">
                                ${params.otp}
                            </div>
                            <p style="color: #9ca3af; margin: 15px 0 0 0; font-size: 14px;">Valid for 5 minutes</p>
                        </div>
                        
                        <div style="background: white; padding: 20px; border-radius: 8px; border-left: 4px solid #7c3aed;">
                            <h3 style="color: #374151; margin: 0 0 15px 0;">Request Details</h3>
                            <table style="width: 100%; border-collapse: collapse;">
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; color: #374151;">Discount Type:</td>
                                    <td style="padding: 8px 0; color: #6b7280;">${discountTypeLabel} Discount</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; color: #374151;">Requested By:</td>
                                    <td style="padding: 8px 0; color: #6b7280;">${params.requestedBy}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; color: #374151;">Reason:</td>
                                    <td style="padding: 8px 0; color: #6b7280;">${params.reason}</td>
                                </tr>
                            </table>
                        </div>
                        
                        <div style="margin-top: 20px; padding: 15px; background: #fef3c7; border-radius: 8px; text-align: center;">
                            <p style="margin: 0; color: #92400e; font-size: 14px;">
                                ⚠️ Do not share this OTP with anyone. If you did not request this, please ignore this email.
                            </p>
                        </div>
                    </div>
                </div>
            `;

            const fromEmail = config.smtp_from_email;

            const mailOptions = {
                from: `"${params.restaurantName} POS" <${fromEmail}>`,
                to: params.recipientEmail,
                subject: `🔐 Discount Approval OTP - ${params.otp}`,
                html: emailHtml,
            };

            if (!this.transporter) {
                throw new Error('Email transporter not initialized');
            }

            const result = await this.transporter.sendMail(mailOptions);
            console.log('Discount OTP email sent successfully:', result.messageId);
            return { success: true, messageId: result.messageId };

        } catch (error) {
            console.error('Error sending discount OTP email:', error);
            throw error;
        }
    }

    /**
     * Send IP Change OTP email to authorized users
     */
    async sendIPChangeOTPEmail(params: {
        recipientEmail: string;
        recipientName?: string;
        otp: string;
        restaurantName: string;
        currentIp: string;
        expectedIp: string;
    }): Promise<EmailResult> {
        try {
            const config = await this.getCompanyConfig();
            await this.initializeTransporter();

            const emailHtml = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <div style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white; padding: 30px; text-align: center;">
                        <h1 style="margin: 0; font-size: 28px;">🔒 Network Verification Required</h1>
                        <p style="margin: 10px 0 0 0; opacity: 0.9;">${params.restaurantName}</p>
                    </div>
                    
                    <div style="padding: 30px; background: #f9fafb;">
                        <div style="background: white; padding: 30px; border-radius: 12px; text-align: center; margin-bottom: 20px;">
                            <p style="color: #6b7280; margin: 0 0 15px 0;">Your One-Time Password (OTP) for network verification:</p>
                            <div style="background: linear-gradient(135deg, #f59e0b, #d97706); color: white; font-size: 36px; font-weight: bold; letter-spacing: 8px; padding: 20px 30px; border-radius: 8px; display: inline-block;">
                                ${params.otp}
                            </div>
                            <p style="color: #9ca3af; margin: 15px 0 0 0; font-size: 14px;">Valid for 5 minutes</p>
                        </div>
                        
                        <div style="background: white; padding: 20px; border-radius: 8px; border-left: 4px solid #f59e0b;">
                            <h3 style="color: #374151; margin: 0 0 15px 0;">Network Details</h3>
                            <table style="width: 100%; border-collapse: collapse;">
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; color: #374151;">Expected IP:</td>
                                    <td style="padding: 8px 0; color: #6b7280; font-family: monospace;">${params.expectedIp}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; font-weight: bold; color: #374151;">Detected IP:</td>
                                    <td style="padding: 8px 0; color: #dc2626; font-family: monospace;">${params.currentIp}</td>
                                </tr>
                            </table>
                        </div>
                        
                        <div style="margin-top: 20px; padding: 15px; background: #fef3c7; border-radius: 8px; text-align: center;">
                            <p style="margin: 0; color: #92400e; font-size: 14px;">
                                ⚠️ Someone is trying to access the POS from a different network. 
                                Only share this OTP if you authorize this change.
                            </p>
                        </div>
                    </div>
                </div>
            `;

            const fromEmail = config.smtp_from_email;

            const mailOptions = {
                from: `"${params.restaurantName} POS" <${fromEmail}>`,
                to: params.recipientEmail,
                subject: `🔒 Network Verification OTP - ${params.otp}`,
                html: emailHtml,
            };

            if (!this.transporter) {
                throw new Error('Email transporter not initialized');
            }

            const result = await this.transporter.sendMail(mailOptions);
            console.log('IP Change OTP email sent successfully:', result.messageId);
            return { success: true, messageId: result.messageId };

        } catch (error) {
            console.error('Error sending IP Change OTP email:', error);
            throw error;
        }
    }
}

export default EmailService;
