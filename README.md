# Caudal — Finanzas Personales y Metas de Ahorro (Venezuela)

Aplicación Web Progresiva (PWA) mobile-first, 100% local y offline-first (IndexedDB + localStorage), diseñada con estética fintech minimalista para gestionar finanzas diarias, cuentas multimoneda, tasas en tiempo real de Venezuela, cuotas Cashea, tarjetas de crédito y metas de ahorro quincenales.

## Stack Técnico
- **React 19 + Vite**
- **Tailwind CSS v4**
- **Lucide Icons**
- **Recharts** (Dona de categorías, barras Ingresos vs. Gastos, línea de evolución patrimonial y curva de planes de ahorro)
- **SheetJS (`xlsx`)** para exportación de libros Excel de 5 hojas en el cliente
- **PWA** (`manifest.webmanifest` + Service Worker `sw.js` para uso offline e instalación en Android/iOS)

## Ejecución local
```bash
npm install
npm run dev
```

## Compilación para producción (PWA)
```bash
npm run build
npm run preview
```

## Instalación como App en teléfono (Android / iOS)
1. Publica la carpeta `dist/` en cualquier hosting estático gratuito con HTTPS (Vercel, Netlify, Cloudflare Pages o GitHub Pages).
2. **Android (Chrome):** abre la URL → menú `⋮` → **Instalar aplicación** (o usa el botón "Instalar app ahora" en Ajustes).
3. **iOS (Safari):** abre la URL → botón **Compartir** → **Agregar a pantalla de inicio**.
4. Todos los datos, cuentas, movimientos y últimas tasas se guardan localmente en tu dispositivo.
