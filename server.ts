import express, { Request } from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { google } from "googleapis";
import cookieSession from "cookie-session";
import dotenv from "dotenv";

dotenv.config();

// Extend the Request interface to include session
interface SessionRequest extends Request {
  session: {
    tokens?: any;
    [key: string]: any;
  } | null;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  app.use(
    cookieSession({
      name: "session",
      keys: [process.env.SESSION_SECRET || "default-secret"],
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      secure: true,
      sameSite: "none",
    })
  );

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${process.env.APP_URL}/auth/callback`
  );

  // --- Auth Routes ---
  app.get("/api/auth/url", (req, res) => {
    const url = oauth2Client.generateAuthUrl({
      access_type: "offline",
      scope: [
        "https://www.googleapis.com/auth/userinfo.profile",
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/spreadsheets",
      ],
      prompt: "consent",
    });
    res.json({ url });
  });

  app.get("/auth/callback", async (req: Request, res) => {
    const { code } = req.query;
    try {
      const { tokens } = await oauth2Client.getToken(code as string);
      (req as any).session.tokens = tokens;
      res.send(`
        <html>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Authentication successful. This window should close automatically.</p>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("Auth error:", error);
      res.status(500).send("Authentication failed");
    }
  });

  app.get("/api/auth/status", (req: Request, res) => {
    res.json({ isAuthenticated: !!(req as any).session?.tokens });
  });

  app.post("/api/auth/logout", (req: Request, res) => {
    (req as any).session = null;
    res.json({ success: true });
  });

  // --- Google Sheets API Routes ---
  app.get("/api/sheets/data", async (req: Request, res) => {
    if (!(req as any).session?.tokens) return res.status(401).json({ error: "Unauthorized" });
    
    const { spreadsheetId, range } = req.query;
    if (!spreadsheetId || !range) return res.status(400).json({ error: "Missing parameters" });

    oauth2Client.setCredentials((req as any).session.tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    try {
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId: spreadsheetId as string,
        range: range as string,
      });
      res.json({ values: response.data.values });
    } catch (error) {
      console.error("Sheets read error:", error);
      res.status(500).json({ error: "Failed to read sheet" });
    }
  });

  app.post("/api/sheets/save", async (req: Request, res) => {
    if (!(req as any).session?.tokens) return res.status(401).json({ error: "Unauthorized" });
    
    const { spreadsheetId, range, values } = req.body;
    if (!spreadsheetId || !range || !values) return res.status(400).json({ error: "Missing parameters" });

    const tokens = (req as any).session.tokens;
    oauth2Client.setCredentials(tokens);
    const sheets = google.sheets({ version: "v4", auth: oauth2Client });

    try {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: "RAW",
        requestBody: { values },
      });
      res.json({ success: true });
    } catch (error) {
      console.error("Sheets write error:", error);
      res.status(500).json({ error: "Failed to save to sheet" });
    }
  });

  // --- Vite Middleware ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
