# Kidde HomeSafe

Integra sus detectores conectados Kidde HomeSafe en Gladys: detectores de humo, de monóxido de carbono (CO), humo + CO, calidad del aire interior y fuga de agua + helada. Las alarmas, la batería, el fin de vida útil y las pruebas aparecen en Gladys, y puede probar, silenciar o identificar un detector desde Gladys.

Los detectores se leen desde la **nube de Kidde** (el servicio que usa la aplicación Kidde): no tienen API local. Kidde HomeSafe se vende en Estados Unidos y Canadá.

## Antes de empezar

- Instale sus detectores con la aplicación **Kidde** y compruebe que aparecen en ella.
- Tenga a mano el correo y la contraseña de su cuenta Kidde.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Kidde HomeSafe** y haga clic en **Instalar**.
3. Espere a que el contenedor arranque: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

| Campo                          | Qué introducir                                                             |
| ------------------------------ | -------------------------------------------------------------------------- |
| Correo electrónico             | El correo de su cuenta de la aplicación Kidde.                             |
| Contraseña                     | Su contraseña. Se guarda en Gladys y solo se envía a Kidde.                |
| Intervalo de actualización (s) | Frecuencia de lectura de la nube de Kidde (30 s por defecto, mínimo 15 s). |

Guarde y haga clic en **Probar la conexión**: la integración inicia sesión y cuenta sus detectores.

En el primer inicio de sesión, Kidde puede enviar una notificación a la aplicación Kidde para autorizar la nueva conexión: **acéptela**, si no las lecturas se detienen. La sesión se guarda en el volumen de datos de la integración: un reinicio no vuelve a iniciar sesión.

## Dispositivos

Abra la pestaña **Descubrimiento** y añada sus detectores. Cada detector recibe las funciones que reporta:

- **Smoke** (humo), **Carbon monoxide** (CO), **Water leak** (fuga de agua): las alarmas (0 = normal, 1 = alarma);
- **Smoke alarm hushed** (alarma de humo silenciada), **CO level** (nivel de CO en ppm);
- **Battery low** (batería baja), **Battery** (%), **Days before replacement** (días antes del reemplazo);
- **Temperature** (°C) y, en los modelos de calidad del aire, **Humidity**, **Air pressure**, **CO2**, **Total VOC** y **Air quality index**;
- los interruptores **Test** (probar), **Hush** (silenciar) e **Identify (beep)** (identificar). Test y Hush vuelven a apagado una vez enviado el comando; solo existen en los detectores de humo.

Cuando la nube de Kidde pierde el contacto con un detector, su insignia indica **inaccesible**.

## Escenas y paneles

**Disparadores de escena** (filtros opcionales por detector y tipo de evento):

- **Alarma Kidde activada**: humo, CO, fuga de agua o helada. Variables: tipo de alarma, nombre del detector, hogar, nivel de CO.
- **Alarma Kidde finalizada**: el detector ya no está en alarma.
- **Fallo de un detector Kidde**: batería baja, fin de vida útil o fallo del sensor.
- **Detector Kidde en línea/sin conexión**: la nube perdió o recuperó un detector.
- **Detector Kidde probado**: se realizó una autoprueba (botón de prueba o aplicación).

**Acciones de escena**:

- **Probar un detector Kidde**: inicia la autoprueba (la sirena suena brevemente). Salida: prueba enviada.
- **Silenciar alarmas Kidde**: silencia un detector, o todos los que tienen alarma de humo si no se elige ninguno. Salida: número de detectores silenciados.
- **Identificar un detector Kidde**: inicia o detiene el pitido que ayuda a encontrar un detector.
- **Actualizar detectores Kidde**: lee la nube ahora. Salidas: detectores, detectores en alarma, sin conexión, baterías bajas — útiles en una condición.

**Widget del panel** — **Detectores Kidde**: el número de alarmas, baterías bajas y detectores sin conexión, una línea por detector (alarmas primero, en rojo), un botón **Actualizar** y, durante una alarma de humo, un botón **Silenciar** (con confirmación).

## Bueno saber

- Gladys no sustituye la sirena de sus detectores ni las notificaciones de la aplicación Kidde: consérvelas.
- Si la configuración muestra «Kidde rechazó el correo o la contraseña», corríjalos y guarde: la integración no reintenta sola unas credenciales rechazadas.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-kidde-homesafe/issues).
