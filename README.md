# Pharma Dream · Panel de pedidos (vista previa)

Prototipo navegable con **datos ficticios** del panel de pedidos de Pharma Dream. Cinco perfiles, cada uno con su resumen, su menú y sus permisos:

| Perfil | Enfoque |
|---|---|
| CEO | Visión completa, equipo y usuarios |
| Ventas | Pedidos nuevos, confirmación, reportes de ventas |
| Inventario | Stock, alistamiento y despacho (sin precios) |
| Administración | Operación, productos, precios y auditoría |
| Reparto | Entregas desde el celular (sin precios) |

En la pantalla de ingreso se elige el perfil. También se puede cambiar de perfil con ⌘K / Ctrl+K.

**No es la versión final:** no hay conexión a Firebase, Telegram ni Gmail; los pedidos "en vivo" son simulados.

Desarrollo: `npm install && npm run dev` (http://127.0.0.1:5174). Verificar: `npx tsc --noEmit && npm run build`.
