import { query } from "@core/database/connection";
import { IEmailService } from "@core/email/email.service";
import { EmailService } from "@core/email/email.service";


const MAX_RETRIES = 5;


export class OutboxWorker {
    private isRunning = false;
    private timer: NodeJS.Timeout | null = null;

    constructor(
        private emailService: IEmailService = new EmailService(),
        private pollIntervalMs = 3000
    ) { }

    start(): void {
        if (this.isRunning) return;
        this.isRunning = true;
        this.scheduleNext();
    }

    stop(): void {
        this.isRunning = false;
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }
    }

    private scheduleNext(): void {
        if (!this.isRunning) return;

        this.timer = setTimeout(async () => {
            try {
                await this.processPendingEvents();
            } catch (err) {
                console.error('[OutboxWorker] Error processing events:', err);
            } finally {
                this.scheduleNext()
            }
        }, this.pollIntervalMs);
    }

    private async recoverStuckProcessing(): Promise<void> {
        await query(
            `UPDATE identity.outbox
             SET status = CASE WHEN retry_count + 1 >= $1 THEN 'FAILED' ELSE 'PENDING' END,
                 retry_count = retry_count + 1,
                 last_error = 'Worker lease expired (crash recovery)',
                 locked_at = NULL
             WHERE status = 'PROCESSING'
               AND locked_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes'`,
            [MAX_RETRIES]
        );
    }

    async processPendingEvents() {
        await this.recoverStuckProcessing();
        const result = await query(
            `UPDATE identity.outbox
        SET status = 'PROCESSING'
        WHERE id IN (
            SELECT id
            FROM identity.outbox
            WHERE status = 'PENDING'
            LIMIT 10
            FOR UPDATE SKIP LOCKED
        )
        RETURNING id, event_type, retry_count, payload`
        )

        for (const event of result.rows) {
            try {
                if (event.event_type === 'SEND_VERIFICATION_EMAIL') {
                    await this.emailService.sendVerificationEmail(
                        event.payload.email,
                        event.payload.firstName,
                        event.payload.token
                    );
                } else if (event.event_type === 'SEND_PASSWORD_RESET_EMAIL') {
                    await this.emailService.sendPasswordResetEmail(
                        event.payload.email,
                        event.payload.firstName,
                        event.payload.token
                    );
                }
                await query(
                    `UPDATE identity.outbox 
                SET status = 'COMPLETED', processed_at = CURRENT_TIMESTAMP
                WHERE id = $1`,
                    [event.id]
                );
            } catch (err: any) {
                const retryCount = event.retry_count + 1
                const newStatus = retryCount >= MAX_RETRIES ? 'FAILED' : 'PENDING';

                await query(
                    `UPDATE identity.outbox
                SET status = $1, retry_count = $2, last_error = $3
                WHERE id = $4`,
                    [newStatus, retryCount, err.message, event.id]
                )
            }
        }
    }
}




