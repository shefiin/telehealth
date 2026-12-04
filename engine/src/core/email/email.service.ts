import nodemailer, { Transporter } from 'nodemailer';
import { logger } from '@core/logger/logger';

export interface IEmailService {
    sendVerificationEmail(to: string, firstName: string, token: string): Promise<void>;
    sendPasswordResetEmail(to: string, firstName: string, token: string): Promise<void>;
}


export class EmailService implements IEmailService {
    private transporter: Transporter;

    constructor() {
        this.transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || 'localhost',
            port: parseInt(process.env.SMTP_PORT || '1025', 10),
            secure: false,
        });
    }

    async sendVerificationEmail(to: string, firstName: string, token: string): Promise<void> {
        const appUrl = process.env.APP_URL || 'http://localhost:5000';
        const verificationLink = `${appUrl}/api/v1/auth/verify-email?token=${token}`;

        const mailOptions = {
            from: process.env.EMAIL_FROM || 'noreply@telehealth.io',
            to,
            subject: 'Verify your Telehealth account',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <h2>Welcome to Telehealth, ${firstName}!</h2>
                    <p>Thank you for registering. Please verify your email address to activate your account and access clinical features.</p>
                    <div style="margin: 30px 0;">
                        <a href="${verificationLink}" 
                           style="background-color: #0066cc; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">
                           Verify Email Address
                        </a>
                    </div>
                    <p style="color: #666; font-size: 14px;">This link will expire in 24 hours.</p>
                    <p style="color: #999; font-size: 12px;">If you did not create an account, you can safely ignore this email.</p>
                </div>
            `,
        };

        await this.transporter.sendMail(mailOptions);
        logger.info({ to, event: 'EMAIL_DISPATCHED' }, 'Verification email sent successfully');
    }

    async sendPasswordResetEmail(to: string, firstName: string, token: string): Promise<void> {
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
        const resetLink = `${frontendUrl}/reset-password?token=${token}`;

        const mailOptions = {
            from: process.env.EMAIL_FROM || 'noreply@telehealth.io',
            to,
            subject: 'Reset your Telehealth password',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <h2>Password Reset Request</h2>
                    <p>Hi ${firstName}, we received a request to reset your Telehealth password.</p>
                    <div style="margin: 30px 0;">
                        <a href="${resetLink}" 
                           style="background-color: #0066cc; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">
                           Reset Password
                        </a>
                    </div>
                    <p style="color: #666; font-size: 14px;">This link will expire in 1 hour.</p>
                    <p style="color: #999; font-size: 12px;">If you did not request a password reset, you can safely ignore this email.</p>
                </div>
            `,
        };

        await this.transporter.sendMail(mailOptions);
        logger.info({ to, event: 'PASSWORD_RESET_EMAIL_DISPATCHED' }, 'Password reset email sent successfully');
    }
}












