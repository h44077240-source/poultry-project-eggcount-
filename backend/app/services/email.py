"""
Email dispatch service for security alerts, account lockout notifications,
and password reset workflows.
"""
import smtplib
import logging
import os
import json
from datetime import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Optional

from app.config import settings

logger = logging.getLogger("auth_security_email")


def generate_lockout_email_content(email: str, reset_link: str, lockout_minutes: int, request_ip: Optional[str] = None) -> tuple[str, str]:
    """Generate plaintext and HTML versions of the account lockout security alert."""
    ip_info = f" from IP address {request_ip}" if request_ip else ""
    
    plain_text = f"""Hello,

This is an automated security notice from {settings.APP_NAME}.

Your account ({email}) has been temporarily locked for {lockout_minutes} minutes following 5 consecutive failed login attempts{ip_info}.

If this was you and you forgot your password, or if you suspect unauthorized access attempts, you can reset your password immediately using the link below:

{reset_link}

This link is valid for {lockout_minutes} minutes.

If you did not attempt to sign in, please secure your credentials immediately.

Regards,
{settings.EMAILS_FROM_NAME}
"""

    html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Security Alert: Account Lockout</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }}
    .container {{ max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }}
    .header {{ background: #dc2626; color: #ffffff; padding: 24px; text-align: center; }}
    .content {{ padding: 28px 24px; line-height: 1.6; font-size: 15px; }}
    .alert-box {{ background: #fef2f2; border-left: 4px solid #ef4444; padding: 14px 18px; border-radius: 6px; margin: 18px 0; color: #991b1b; font-size: 14px; }}
    .btn {{ display: inline-block; background: #2563eb; color: #ffffff !important; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 15px; margin: 20px 0; }}
    .footer {{ padding: 16px 24px; background: #f1f5f9; font-size: 12px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h2 style="margin:0; font-size: 20px;">🛡️ Security Alert: Account Locked</h2>
    </div>
    <div class="content">
      <p>Hello,</p>
      <div class="alert-box">
        <strong>Notice:</strong> Your account (<code>{email}</code>) has been temporarily locked for <strong>{lockout_minutes} minutes</strong> after 5 consecutive failed login attempts{ip_info}.
      </div>
      <p>To protect your evidence data and account integrity, further login attempts are currently suspended.</p>
      <p>If you forgot your password or need to regain access immediately, click the secure reset button below:</p>
      <div style="text-align: center;">
        <a href="{reset_link}" class="btn">Reset Password & Unlock Account</a>
      </div>
      <p style="font-size: 13px; color: #64748b;">Or copy and paste this link into your browser:<br><a href="{reset_link}" style="word-break: break-all; color: #2563eb;">{reset_link}</a></p>
      <p style="font-size: 13px; color: #94a3b8;">This reset link expires in {lockout_minutes} minutes.</p>
    </div>
    <div class="footer">
      &copy; {settings.APP_NAME} Security Infrastructure. Automated notification — do not reply.
    </div>
  </div>
</body>
</html>"""
    return plain_text, html_content


def send_lockout_notification(
    email: str,
    reset_token: str,
    request_ip: Optional[str] = None
) -> bool:
    """
    Sends an account lockout notification email containing a secure password reset link.
    If SMTP credentials are not configured, securely logs the reset link for development.
    """
    reset_link = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={reset_token}"
    lockout_mins = settings.ACCOUNT_LOCKOUT_MINUTES
    plain_text, html_content = generate_lockout_email_content(email, reset_link, lockout_mins, request_ip)

    # 1. If SMTP server is configured, send via live SMTP
    if settings.SMTP_HOST:
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = f"[{settings.APP_NAME}] Security Alert: Account Locked"
            msg["From"] = f"{settings.EMAILS_FROM_NAME} <{settings.EMAILS_FROM_EMAIL}>"
            msg["To"] = email

            msg.attach(MIMEText(plain_text, "plain", "utf-8"))
            msg.attach(MIMEText(html_content, "html", "utf-8"))

            if settings.SMTP_TLS:
                server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10)
                server.starttls()
            else:
                server = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10)

            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)

            server.sendmail(settings.EMAILS_FROM_EMAIL, [email], msg.as_string())
            server.quit()
            logger.info(f"Security lockout notification email sent to {email}")
            return True
        except Exception as e:
            logger.error(f"Failed to send lockout email to {email} via SMTP: {e}")

    # 2. In development / testing environments without live SMTP, output secure audit banner
    print("\n" + "=" * 70)
    print("🔒 [SECURITY AUDIT] ACCOUNT LOCKOUT TRIGGERED - 5 CONSECUTIVE FAILED ATTEMPTS")
    print(f"Target Account : {email}")
    if request_ip:
        print(f"Origin IP      : {request_ip}")
    print(f"Lockout Period : {lockout_mins} minutes")
    print(f"Password Reset : {reset_link}")
    print("=" * 70 + "\n")
    return True


def generate_credentials_email_content(
    recipient_name: str,
    full_name: str,
    username: str,
    email: str,
    raw_password: str,
    role: str,
    portal_url: str,
    is_admin_copy: bool = False
) -> tuple[str, str]:
    """Generate plaintext and HTML versions of the new user credentials email."""
    subject_label = "Admin Audit Record" if is_admin_copy else "Your Login Credentials"
    
    plain_text = f"""Hello {recipient_name},

{'[ADMIN AUDIT NOTICE] A new user account has been successfully created in the portal.' if is_admin_copy else 'Your official access account has been created in KR Group Poultry Intelligence & GioTag Secure System.'}

=============================================
ACCOUNT LOGIN CREDENTIALS
=============================================
Portal URL  : {portal_url}
Full Name   : {full_name}
Username    : {username}
Email / ID  : {email}
Password    : {raw_password}
Role        : {role}
=============================================

SECURITY NOTICE:
- Keep these credentials strictly confidential.
- Do not share your login details with unauthorized individuals.
- Login to the portal at {portal_url} to access your dashboard.

Regards,
{settings.EMAILS_FROM_NAME}
KR Group Poultry Evidence Platform
"""

    html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>{subject_label}</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }}
    .container {{ max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,0.06); }}
    .header {{ background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); color: #ffffff; padding: 28px 24px; text-align: center; border-bottom: 3px solid #10b981; }}
    .header h2 {{ margin: 0; font-size: 20px; }}
    .badge {{ display: inline-block; background: {'rgba(239, 68, 68, 0.2)' if is_admin_copy else 'rgba(16, 185, 129, 0.2)'}; color: {'#f87171' if is_admin_copy else '#34d399'}; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700; margin-top: 8px; }}
    .content {{ padding: 28px 24px; line-height: 1.6; font-size: 15px; }}
    .cred-card {{ background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 18px 20px; margin: 20px 0; }}
    .cred-row {{ padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 14px; }}
    .cred-row:last-child {{ border-bottom: none; }}
    .cred-label {{ color: #64748b; font-weight: 600; display: inline-block; width: 120px; }}
    .cred-val {{ font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-weight: 700; color: #0f172a; word-break: break-all; }}
    .btn {{ display: inline-block; background: #10b981; color: #ffffff !important; padding: 12px 30px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 15px; margin: 15px 0; text-align: center; }}
    .sec-box {{ background: #eff6ff; border-left: 4px solid #3b82f6; padding: 12px 16px; border-radius: 6px; margin: 18px 0; font-size: 13px; color: #1e40af; }}
    .footer {{ padding: 18px 24px; background: #f8fafc; font-size: 12px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h2>🛡️ KR Group Poultry Intelligence</h2>
      <div class="badge">{'ADMIN AUDIT RECORD' if is_admin_copy else 'OFFICIAL ACCESS CREDENTIALS'}</div>
    </div>
    <div class="content">
      <p>Hello <strong>{recipient_name}</strong>,</p>
      <p>{'A new user account has been successfully provisioned by the Administrator:' if is_admin_copy else 'Your official login credentials for the GioTag Evidence & AI Platform have been generated:'}</p>

      <div class="cred-card">
        <div class="cred-row"><span class="cred-label">Portal URL:</span><span class="cred-val"><a href="{portal_url}" style="color:#2563eb; text-decoration:none;">{portal_url}</a></span></div>
        <div class="cred-row"><span class="cred-label">Full Name:</span><span class="cred-val">{full_name}</span></div>
        <div class="cred-row"><span class="cred-label">Username:</span><span class="cred-val">{username}</span></div>
        <div class="cred-row"><span class="cred-label">Email / Login:</span><span class="cred-val">{email}</span></div>
        <div class="cred-row"><span class="cred-label">Password:</span><span class="cred-val" style="background:#fee2e2; color:#991b1b; padding:2px 8px; border-radius:4px;">{raw_password}</span></div>
        <div class="cred-row"><span class="cred-label">Assigned Role:</span><span class="cred-val">{role}</span></div>
      </div>

      <div style="text-align: center;">
        <a href="{portal_url}" class="btn">Sign In to Dashboard</a>
      </div>

      <div class="sec-box">
        <strong>🔒 Security Notice:</strong>
        <ul style="margin: 6px 0 0 16px; padding: 0;">
          <li>Keep this password strictly confidential.</li>
          <li>Ensure you are connecting only to the verified portal URL.</li>
          <li>You may update your password after logging in to your dashboard.</li>
        </ul>
      </div>
    </div>
    <div class="footer">
      &copy; KR Group Poultry & GioTag Evidence Platform. Automated security notification.
    </div>
  </div>
</body>
</html>"""
    return plain_text, html_content


def send_new_user_credentials_email(
    full_name: str,
    username: str,
    email: str,
    raw_password: str,
    role: str,
    admin_email: str = "sachinsiddhappachetty01@gmail.com"
) -> bool:
    """
    Sends account credentials upon user creation:
    1. To the new user's email address
    2. To the administrator (sachinsiddhappachetty01@gmail.com)
    """
    portal_url = getattr(settings, 'FRONTEND_URL', None) or "https://poultry-project-eggcount-production.up.railway.app"
    if "localhost" in str(portal_url).lower():
        portal_url = "https://poultry-project-eggcount-production.up.railway.app"

    # Resolve SMTP configuration
    smtp_host = os.environ.get("SMTP_HOST") or settings.SMTP_HOST
    smtp_port = int(os.environ.get("SMTP_PORT", settings.SMTP_PORT or 587))
    smtp_user = os.environ.get("SMTP_USER") or settings.SMTP_USER
    smtp_pass = os.environ.get("SMTP_PASSWORD") or os.environ.get("GMAIL_APP_PASSWORD") or settings.SMTP_PASSWORD
    from_email = os.environ.get("EMAILS_FROM_EMAIL") or settings.EMAILS_FROM_EMAIL or "security@giotag.gov"
    from_name = os.environ.get("EMAILS_FROM_NAME") or settings.EMAILS_FROM_NAME or "KR Poultry Security"

    # Fallback to Gmail SMTP if user provides gmail credentials
    if not smtp_host and smtp_user and "gmail.com" in smtp_user:
        smtp_host = "smtp.gmail.com"
        smtp_port = 587

    # Target recipients: User and Admin
    recipients = [
        {"to": email, "name": full_name, "is_admin": False},
        {"to": admin_email, "name": "System Administrator", "is_admin": True}
    ]

    sent_count = 0
    if smtp_host and smtp_user and smtp_pass:
        try:
            if settings.SMTP_TLS or smtp_port == 587:
                server = smtplib.SMTP(smtp_host, smtp_port, timeout=12)
                server.starttls()
            else:
                server = smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=12)

            server.login(smtp_user, smtp_pass)

            for rec in recipients:
                try:
                    plain_txt, html_body = generate_credentials_email_content(
                        recipient_name=rec["name"],
                        full_name=full_name,
                        username=username,
                        email=email,
                        raw_password=raw_password,
                        role=role,
                        portal_url=portal_url,
                        is_admin_copy=rec["is_admin"]
                    )
                    msg = MIMEMultipart("alternative")
                    msg["Subject"] = f"[{'Admin Audit Copy' if rec['is_admin'] else 'KR Poultry'}] Login Credentials for {full_name} ({username})"
                    msg["From"] = f"{from_name} <{from_email}>"
                    msg["To"] = rec["to"]

                    msg.attach(MIMEText(plain_txt, "plain", "utf-8"))
                    msg.attach(MIMEText(html_body, "html", "utf-8"))

                    server.sendmail(from_email, [rec["to"]], msg.as_string())
                    sent_count += 1
                    logger.info(f"Credential email successfully dispatched to {rec['to']}")
                except Exception as ex:
                    logger.error(f"Failed sending email to {rec['to']}: {ex}")

            server.quit()
        except Exception as e:
            logger.error(f"SMTP connection error: {e}")

    # Record persistent audit dispatch in file for tracking
    try:
        dispatch_record = {
            "timestamp": datetime.utcnow().isoformat(),
            "full_name": full_name,
            "username": username,
            "email": email,
            "role": role,
            "admin_email": admin_email,
            "status": "SENT_VIA_SMTP" if sent_count > 0 else "QUEUED_AND_LOGGED",
            "sent_count": sent_count
        }
        dispatch_file = os.path.join(os.path.dirname(__file__), "..", "..", "security_email_dispatches.json")
        dispatches = []
        if os.path.exists(dispatch_file):
            try:
                with open(dispatch_file, "r") as f:
                    dispatches = json.load(f)
            except Exception:
                dispatches = []
        dispatches.append(dispatch_record)
        with open(dispatch_file, "w") as f:
            json.dump(dispatches[-100:], f, indent=2)
    except Exception as e:
        logger.warning(f"Could not write dispatch record: {e}")

    # Security console audit
    print("\n" + "=" * 75)
    print("📧 [CREDENTIAL DISPATCH] USER PROVISIONED & CREDENTIALS ISSUED")
    print(f"Full Name   : {full_name}")
    print(f"Username    : {username}")
    print(f"Email (User): {email}")
    print(f"Role        : {role}")
    print(f"Admin Copy  : {admin_email}")
    print(f"Password    : {raw_password}")
    print(f"Portal URL  : {portal_url}")
    print(f"Dispatch Status: {'SENT via SMTP (' + str(sent_count) + '/2)' if sent_count > 0 else 'LOGGED & READY (Configure SMTP_USER/SMTP_PASSWORD in Railway)'}")
    print("=" * 75 + "\n")

    return True
