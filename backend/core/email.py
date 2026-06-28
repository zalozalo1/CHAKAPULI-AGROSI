import smtplib
from email.message import EmailMessage

from config.config import (
    SMTP_FROM_EMAIL,
    SMTP_FROM_NAME,
    SMTP_HOST,
    SMTP_PASSWORD,
    SMTP_PORT,
    SMTP_REQUIRE,
    SMTP_USERNAME,
    SMTP_USE_SSL,
    SMTP_USE_TLS,
)


def smtp_is_configured() -> bool:
    return bool(SMTP_HOST and SMTP_FROM_EMAIL)


def send_verification_email(*, to_email: str, code: str) -> None:
    send_code_email(
        to_email=to_email,
        code=code,
        subject="Your AGROSI verification code",
        intro="Your AGROSI verification code is:",
        dev_label="Verification code",
    )


def send_password_reset_email(*, to_email: str, code: str) -> None:
    send_code_email(
        to_email=to_email,
        code=code,
        subject="Your AGROSI password reset code",
        intro="Your AGROSI password reset code is:",
        dev_label="Password reset code",
    )


def send_code_email(*, to_email: str, code: str, subject: str, intro: str, dev_label: str) -> None:
    if not smtp_is_configured():
        if SMTP_REQUIRE:
            raise RuntimeError("SMTP is not configured. Set SMTP_HOST and SMTP_FROM_EMAIL.")
        print(f"[DEV EMAIL] {dev_label} for {to_email}: {code}")
        return

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = f"{SMTP_FROM_NAME} <{SMTP_FROM_EMAIL}>"
    message["To"] = to_email

    # Plain-text fallback — always include for non-HTML clients.
    message.set_content(
        "\n".join(
            [
                intro,
                "",
                code,
                "",
                "This code expires soon. If you did not request it, ignore this email.",
            ]
        )
    )

    html_body = _build_code_email_html(intro, code)
    message.add_alternative(html_body, subtype="html")

    if SMTP_USE_SSL:
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT) as smtp:
            _send(smtp, message)
    else:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as smtp:
            if SMTP_USE_TLS:
                smtp.starttls()
            _send(smtp, message)


def _build_code_email_html(intro: str, code: str) -> str:
    return """\
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#0A100A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%%" cellpadding="0" cellspacing="0" style="background-color:#0A100A;">
    <tr>
      <td align="center" style="padding:48px 16px;">
        <table width="100%%" cellpadding="0" cellspacing="0" style="max-width:420px;">
          <!-- header -->
          <tr>
            <td align="center" style="padding-bottom:32px;">
              <span style="font-size:28px;color:#3DDC84;">🌿</span>
              <div style="font-size:22px;font-weight:700;color:#3DDC84;margin-top:8px;">AGROSI</div>
            </td>
          </tr>
          <!-- intro -->
          <tr>
            <td align="center" style="padding:0 8px 20px;">
              <div style="font-size:15px;color:#F2F7F2;line-height:1.5;">%(intro)s</div>
            </td>
          </tr>
          <!-- code card -->
          <tr>
            <td align="center" style="padding:0 8px 20px;">
              <table width="100%%" cellpadding="0" cellspacing="0" style="background-color:#111A11;border-radius:14px;border:1px solid #1F2D1F;">
                <tr>
                  <td align="center" style="padding:28px 24px;">
                    <div style="font-family:'Courier New',monospace;font-size:34px;font-weight:700;letter-spacing:8px;color:#3DDC84;word-break:break-all;">%(code)s</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- expiry -->
          <tr>
            <td align="center" style="padding:0 8px 24px;">
              <div style="font-size:13px;color:#A6B5A6;line-height:1.5;">
                This code expires soon.<br>
                If you did not request this code, please ignore this email.
              </div>
            </td>
          </tr>
          <!-- divider -->
          <tr>
            <td style="padding:0 8px 16px;">
              <hr style="border:none;border-top:1px solid #1F2D1F;">
            </td>
          </tr>
          <!-- footer -->
          <tr>
            <td align="center" style="padding:0 8px;">
              <div style="font-size:11px;color:#6E7E6E;">AGROSI — Smart Farming for Georgia</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>""" % {"intro": intro, "code": code}


def _send(smtp: smtplib.SMTP, message: EmailMessage) -> None:
    if SMTP_USERNAME and SMTP_PASSWORD:
        smtp.login(SMTP_USERNAME, SMTP_PASSWORD)
    smtp.send_message(message)
