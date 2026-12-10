# IBPR & Personel Mapping Integration (KAI)

Aplikasi web interaktif berbasis Next.js + Leaflet (CartoDB 3 Tema: Positron, Dark Matter, Voyager) untuk pemetaan aset prasarana perkeretaapian (Jalur Rel, Stasiun, JPL dengan status kepemilikan KAI/DJKA, dan Rumah Istirahat), pelacakan data IBPR (termasuk import Excel format KAI seperti IBPR Tarahan), perhitungan kebutuhan personel (PJL, PPKA, Petugas Langsir) sesuai Model SDM, indeks risiko gabungan, serta sinkronisasi 2-arah dengan Google Sheets.

## Akun Login Default (3 Role)
- **Operasi**: `operasi` / `operasi123`
- **Jalan Rel & Jembatan (JJ)**: `jj` / `jj123`
- **Management**: `management` / `mgmt123`

> Untuk produksi di Vercel, Anda dapat mengubah kredensial & secret melalui Environment Variables: `AUTH_SECRET`, `USER_OPERASI`, `PASS_OPERASI`, `USER_JJ`, `PASS_JJ`, `USER_MGMT`, `PASS_MGMT`, dan `GOOGLE_SHEETS_WEBHOOK_URL`.

## Live Sync 2-Arah Google Sheets
1. Buat Google Spreadsheet baru.
2. Buka **Extensions > Apps Script**, tempel isi file `google-apps-script/Code.gs`, lalu **Save**.
3. Klik **Deploy > New deployment > Web app** (*Execute as: Me*, *Who has access: Anyone*).
4. Salin URL `/exec` lalu tempel di tombol **Google Sheets** pada navbar aplikasi (atau set sebagai env `GOOGLE_SHEETS_WEBHOOK_URL` di Vercel).

## Integrasi CARTO 3 (Layer & Dataset dari CARTO Cloud Native)
Aplikasi sudah mendukung **CARTO Maps API v3** melalui endpoint server `/api/carto` dan tombol **CARTO 3** di halaman **Peta Interaktif**.
1. Buat file `.env.local` (untuk lokal) atau isi di **Vercel → Settings → Environment Variables**:
   - `CARTO_API_BASE_URL`: URL API workspace CARTO Anda (misal `https://gcp-us-east1.api.carto.com`)
   - `CARTO_ACCESS_TOKEN`: Access Token / API Key CARTO 3 Anda
   - `CARTO_CONNECTION_NAME`: nama connection CARTO (default `carto_dw`)
2. Di halaman **Peta Interaktif**, klik tombol **CARTO 3**, lalu tambahkan **Table Name** atau **SQL Query** dari workspace CARTO Anda untuk menampilkannya langsung sebagai layer GeoJSON di peta.

## Deploy ke GitHub (`angelikafendys`) & Vercel
```bash
git remote add origin https://github.com/angelikafendys/personel-mapping.git
git branch -M main
git push -u origin main
```
Kemudian di dashboard Vercel, klik **Add New Project**, pilih repository `angelikafendys/personel-mapping`, lalu klik **Deploy**.
