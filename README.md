<h1 align='center'> MARIN BOT - MD ⭐️ </h1>

<p align="center">
<img src="https://files.catbox.moe/5mbwu1.gif" />
<p/>


<p align="center"
<a href="https://github.com/yzhy3"><img title="Author" src="https://img.shields.io/badge/Marin MD-black?style=for-the-badge&logo=whatsApp"></a>
<p/>


<div align="center">

[![WhatsApp](https://img.shields.io/badge/CHANNEL-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://whatsapp.com/channel/0029Vb8luQW7tkjDFECAgn07)
[![WhatsApp](https://img.shields.io/badge/Support-2CA5E0?style=for-the-badge&logo=whatsapp&logoColor=white)](https://wa.me/50764866337)
[![WhatsApp](https://img.shields.io/badge/GROUP-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://chat.whatsapp.com/KImDEkKixQRCGy4S6QBYxE?s=cl&p=i&iam=2)

</div>

### 🌱 Descripción!

Marin-MD es un bot multifunción para WhatsApp impulsado por la librería `Baileys`. Está diseñado para automatizar tareas, entretener y llevar la gestión de tus chats y grupos al siguiente nivel con herramientas rápidas y versátiles.

### ✨ Características
- 🤖 Sistema multidispositivo con Sub-Bots.
- 🛡️ Administración y moderación de grupos.
- 💰 Economía, niveles y recompensas.
- 🎮 Juegos y entretenimiento.
- 📥 Descargas de redes sociales.
- 🔎 Búsquedas de contenido.
- 🎨 Creación y personalización de stickers.
- 🧠 Herramientas de inteligencia artificial.
- ⚙️ Comandos de configuración y administración.


---

## Despliegue en BoxMineWorld

[![Logo BoxMineWorld](https://boxmineworld.com/images/Logo.png)](https://boxmineworld.com)

<details>
  <summary><b>:paperclip: Enlaces Importantes</b></summary>


- **Registrate:**
[https://dash.boxmineworld.com/register?ref=ineXjLn1](https://dash.boxmineworld.com/register?ref=ineXjLn1)
- **Sitio Web:** [https://boxmineworld.com](https://boxmineworld.com)  
- **Área de Clientes:** [https://dash.boxmineworld.com](https://dash.boxmineworld.com)  
- **Panel de Control:** [https://panel.boxmineworld.com](https://panel.boxmineworld.com)  
- **Documentación:** [https://docs.boxmineworld.com](https://docs.boxmineworld.com)  
- **Comunidad de Discord:** [¡Únete aquí!](https://discord.gg/84qsr4v)

</details>


---

### Creador y Colaboradores

<div align="center">
  <a href="https://github.com/yzhy3">
    <img src="https://github.com/yzhy3.png" width="110" height="110" alt="lzzin.xyz" />
  </a>
  <p><strong>yzhy3</strong> — Creador 🌱</p>
</div>

<p align="center">
  <a href="https://github.com/SEBASby10">
  <img src="https://github.com/SEBASby10.png" width="110" height="110" alt="pendejo" />
  </a>
</p>



---

## API independiente de Sub-Bots

El proyecto incluye `subbot-api.js`, una API separada del panel existente. Se inicia automáticamente cuando el bot principal conecta. No requiere modificar `panel-server.js` ni `public/index.html`.

Configura en el entorno del servidor:

- `SUBBOT_API_SECRET`: secreto aleatorio de al menos 32 caracteres.
- `SUBBOT_API_PORT`: puerto adicional asignado al servidor (por defecto `3031`).
- `SUBBOT_API_HOST=0.0.0.0`.

La API debe publicarse detrás de HTTPS. En Vercel configura `MARIN_SUBBOT_API_URL` con la URL HTTPS base y `MARIN_SUBBOT_API_SECRET` con el mismo secreto. No expongas ese secreto en el frontend.

Las sesiones de WhatsApp se guardan localmente en `sessions/subs`; la propiedad de cada sesión se registra en `storage/subbot-owners.json`. No borres esas carpetas si deseas conservar las conexiones.
