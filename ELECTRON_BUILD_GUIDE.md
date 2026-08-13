# 🖥️ Guía de Empaquetado en Electron.js - Gestor Pedidos Eleventa

Esta guía detalla los pasos para ejecutar, compilar y empaquetar **GESTOR PEDIDOS ELEVENTA** como una aplicación de escritorio nativa para Windows (`.exe`), así como la configuración de certificados de firma digital de código (**Code Signing**) para evitar las alertas de **Windows SmartScreen** y falsos positivos de antivirus.

---

## 📁 Archivos Configurados en el Proyecto

- **`electron/main.js`**: Proceso principal de Electron. Crea la ventana nativa (`BrowserWindow`), oculta menús no deseados y arranca el servidor backend en producción si es necesario.
- **`electron/preload.js`**: Script de precarga seguro con `contextIsolation: true` para exponer APIs del sistema de forma protegida a la interfaz React.
- **`electron-builder.json`**: Configuración de empaquetado para generar el instalador de Windows (**NSIS**) y la versión **Portable** `.exe`.
- **`vite.config.ts`**: Configurado con `base: './'` para asegurar que las rutas de imágenes, scripts y CSS no se rompan al ejecutarse desde el protocolo local `file://`.

---

## 🚀 Comandos para Desarrollo y Empaquetado

### 1. Iniciar en Modo Desarrollo (Electron + React Vite HMR)
Para probar la aplicación en una ventana de Electron mientras desarrollas:
```bash
npm run electron:dev
```
Este comando inicia el servidor local de desarrollo y levanta la ventana nativa de Electron automáticamente.

### 2. Generar el Instalador para Windows (`.exe`)
Para compilar React y empaquetar el ejecutable de Windows:
```bash
npm run electron:build:win
```
Los archivos finales generados se guardarán en la carpeta **`release/`**:
- **`Gestor Pedidos Eleventa Setup 2.4.5.exe`** (Instalador ejecutable de Windows)
- **`Gestor Pedidos Eleventa 2.4.5.exe`** (Versión ejecutable portable)

### 3. Generar Versión Descomprimida para Pruebas Rápidas
```bash
npm run electron:pack
```

---

## 🛡️ Configuración de Firma Digital para Windows SmartScreen

Cuando se ejecuta un archivo `.exe` nuevo o no firmado en Windows, **Windows Defender SmartScreen** muestra una pantalla azul con el mensaje: *"Windows protegió su PC (Editor desconocido)"*.

Para evitar esta alerta y que Windows reconozca la aplicación como segura y libre de virus, debes firmar el ejecutable con un **Certificado de Firma de Código (Code Signing Certificate)**.

### Paso A: Obtener o Crear un Certificado (.pfx / .p12)

#### Opcion 1: Certificado Comercial Estándar o EV (Recomendado para Producción)
1. Adquiere un certificado de firma de código con una Entidad de Certificación reconocida (Sectigo, DigiCert, GlobalSign).
2. Exporta el certificado en formato `.pfx` o `.p12` y guárdalo en una ubicación segura (ejemplo: `./certs/mi_certificado.pfx`).

#### Opción 2: Certificado Autofirmado (Para Pruebas Internas en PowerShell)
Si deseas hacer pruebas en tu red local o equipos de la empresa:
```powershell
New-SelfSignedCertificate -Type CodeSigningCert -Subject "CN=BambuCode SA de CV" -CertStoreLocation "Cert:\CurrentUser\My"
```
Luego exporta el certificado desde la consola de certificados de Windows (`certmgr.msc`) como archivo `.pfx` con contraseña.

---

### Paso B: Configurar Variables de Entorno en Windows / CI/CD

`electron-builder` detecta automáticamente los certificados mediante las variables de entorno `CSC_LINK` y `CSC_KEY_PASSWORD`.

#### En CMD (Windows):
```cmd
set CSC_LINK=C:\Ruta\A\Tu\Certificado.pfx
set CSC_KEY_PASSWORD=TuContraseñaDelCertificado123
npm run electron:build:win
```

#### En PowerShell (Windows):
```powershell
$env:CSC_LINK="C:\Ruta\A\Tu\Certificado.pfx"
$env:CSC_KEY_PASSWORD="TuContraseñaDelCertificado123"
npm run electron:build:win
```

#### En Archivo `.env` (Para entornos locales):
```env
CSC_LINK="./certs/bambucode_cert.pfx"
CSC_KEY_PASSWORD="TuContraseñaDelCertificado123"
```

---

## 📊 Resumen de Ajustes en `electron-builder.json`

La configuración de `electron-builder.json` ya incluye los algoritmos requeridos por Microsoft:

```json
{
  "appId": "com.eleventa.gestorpedidos",
  "productName": "GESTOR PEDIDOS ELEVENTA",
  "win": {
    "target": ["nsis", "portable"],
    "icon": "assets/icon.ico",
    "publisherName": "BambuCode SA de CV",
    "signingHashAlgorithms": ["sha256"],
    "certificateFile": "${env.CSC_LINK}",
    "certificatePassword": "${env.CSC_KEY_PASSWORD}"
  },
  "nsis": {
    "oneClick": false,
    "allowToChangeInstallationDirectory": true,
    "createDesktopShortcut": true,
    "createStartMenuShortcut": true,
    "shortcutName": "Gestor Pedidos Eleventa"
  }
}
```

---

## 💡 Consejos de Compatibilidad en Producción

1. **Rutas Relativas:** Toda la compilación usa `base: './'` en `vite.config.ts`, lo que garantiza que los recursos estáticos se carguen sin importar el directorio de instalación de Windows (`C:\Program Files\...`).
2. **Iconos:** Se generaron los recursos en `assets/icon.png` y `assets/icon.ico` para asegurar la apariencia nativa en el escritorio, barra de tareas e instalador NSIS.
