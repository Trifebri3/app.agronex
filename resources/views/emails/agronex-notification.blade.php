<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{{ $title }}</title>
</head>
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="background:#059669;padding:20px 24px;color:#ffffff;">
        <div style="font-size:18px;font-weight:800;letter-spacing:0.02em;">APP AGRONEX</div>
        <div style="font-size:12px;color:#d1fae5;margin-top:2px;">Platform TERRA · Intelijen Keputusan Pertanian</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <p style="margin:0 0 12px 0;font-size:14px;">Halo <strong>{{ $recipientName }}</strong>,</p>
        <h2 style="margin:0 0 14px 0;font-size:16px;color:#0f172a;">{{ $title }}</h2>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;font-size:13.5px;line-height:1.65;white-space:pre-line;color:#334155;">{{ $bodyText }}</div>
        <p style="margin:18px 0 0 0;font-size:12px;color:#64748b;">
          Email ini dikirim otomatis oleh sistem notifikasi APP AGRONEX (Platform TERRA). Anda dapat mengatur preferensi Email &amp; WhatsApp kapan saja melalui menu <strong>Pengaturan</strong>.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>

