const { app, BrowserWindow, shell, Menu } = require("electron");
const path = require("path");

// Wrapper desktop do painel web (https://dramichelletiago.com.br/painel).
// Autenticação Supabase e cookies persistem no userData do app entre sessões.
const ORIGIN = "https://dramichelletiago.com.br";
const APP_URL = `${ORIGIN}/painel`;

let win = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function isInternal(url) {
  return url.startsWith(ORIGIN);
}

// Converte links de WhatsApp (wa.me, api.whatsapp.com, web.whatsapp.com):
// - Windows: usa o esquema whatsapp:// para abrir direto no app WhatsApp Desktop
//   (com fallback para o navegador se não estiver instalado).
// - macOS: redireciona direto para https://web.whatsapp.com/send?... para abrir
//   no WhatsApp Web do consultório no navegador, preservando os emojis UTF-8 e
//   evitando o popup "Abrir WhatsApp?" que chamaria o app nativo (número pessoal).
function openExternal(url) {
  const isWhatsAppLink = /^https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)/.test(url);
  if ((process.platform === "win32" || process.platform === "darwin") && isWhatsAppLink) {
    try {
      const u = new URL(url);
      const phone = u.searchParams.get("phone") ?? (u.pathname.match(/\d{10,15}/) ?? [null])[0];
      const text = u.searchParams.get("text");
      if (phone) {
        const query = `phone=${phone}${text ? `&text=${encodeURIComponent(text)}` : ""}`;
        if (process.platform === "win32") {
          return shell
            .openExternal(`whatsapp://send?${query}`)
            .catch(() => shell.openExternal(url));
        }
        return shell.openExternal(`https://web.whatsapp.com/send?${query}`);
      }
    } catch {
      // URL inválida para conversão: cai para o navegador com a URL original abaixo.
    }
  }
  return shell.openExternal(url);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    title: "Painel — Dra. Michelle",
    backgroundColor: "#FAF5F5",
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.loadURL(APP_URL);
  win.once("ready-to-show", () => win.show());

  // Permite microfone (ditado por voz no odontograma) apenas para a origem interna do painel.
  win.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    const currentUrl = webContents.getURL();
    if (permission === "media" && isInternal(currentUrl)) {
      callback(true);
      return;
    }
    callback(false);
  });

  win.webContents.session.setPermissionCheckHandler(
    (_webContents, permission, requestingOrigin) => {
      return permission === "media" && isInternal(requestingOrigin);
    },
  );

  // Links externos (wa.me, tel:, Google Calendar...) abrem no navegador/sistema,
  // nunca dentro do webview do painel.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternal(url)) {
      return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true } };
    }
    openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (!isInternal(url)) {
      event.preventDefault();
      openExternal(url);
    }
  });
  win.webContents.on("render-process-gone", (_event, details) => {
    if (details.reason !== "clean-exit") {
      win.reload();
    }
  });

  win.on("closed", () => {
    win = null;
  });
}

const menuTemplate =
  process.platform === "darwin"
    ? [{ role: "appMenu" }, { role: "editMenu" }, { role: "viewMenu" }, { role: "windowMenu" }]
    : [{ role: "editMenu" }, { role: "viewMenu" }];

app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate));
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
