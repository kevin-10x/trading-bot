declare module "ml-regression";
declare module "node-telegram-bot-api";
declare module "nodemailer" {
  export interface Transporter {
    sendMail(options: Record<string, unknown>): Promise<unknown>;
  }
  export function createTransport(options: Record<string, unknown>): Transporter;
}
