import nodemailer from 'nodemailer';

let transport;

async function sendViaGmail({ to, subject, text, html }) {
  const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
    // Chưa cấu hình Gmail (máy dev): in nội dung ra console để vẫn thử được luồng.
    console.warn(`[mail] Chưa đặt GMAIL_USER/GMAIL_APP_PASSWORD, không gửi tới ${to}.\n${text}`);
    return;
  }
  transport ??= nodemailer.createTransport({
    service: 'gmail',
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
  });
  await transport.sendMail({ from: `"StudyPTIT" <${GMAIL_USER}>`, to, subject, text, html });
}

// Gọi qua object để test thay được hàm gửi mà không gửi mail thật.
export const mailer = { send: sendViaGmail };
