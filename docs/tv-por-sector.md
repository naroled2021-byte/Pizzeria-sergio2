# TV por sector: instalación y uso

Cada pedido se reparte entre las TV de **Pizzería**, **Parrilla** y **Expedición**. La venta, el número, la comanda impresa, la caja y el stock no cambian. Una vez creadas las tablas, Pizzería y Parrilla aparecen solas en el menú en lugar de Cocina.

## 1. Preparar el servidor (una sola vez)

En este orden, desde la carpeta de la pizzería en el servidor:

1. **Backup de la base:** `pg_dump "$DATABASE_URL_UNPOOLED" -Fc -f pizzeria-antes-de-tv.dump`. Revisar que el archivo exista y no pese 0.
2. **Crear las tablas nuevas:** `npx prisma db execute --file prisma/sql/sectores-crear.sql --schema prisma/schema.prisma`. Solo agrega 6 tablas; no modifica las que ya están.
3. Instalar la versión nueva.

Para volver atrás basta con apagar el botón "Usar las TV por sector". `prisma/sql/sectores-deshacer.sql` borra las 6 tablas y su historial; correrlo solo después de volver a la versión anterior del sistema.

## 2. Configurar los sectores

Pizzería y Parrilla se cargan solas con cada producto. Para corregir algo, entrar con la dirección del sistema terminada en `/admin/sectores` (no está en el menú):

1. En **Productos**, revisar a qué TV va cada cosa. Lo que queda en "Ninguno" (las bebidas) no va a ninguna TV: se suma al entregar.
2. En **Sectores**, ajustar a los cuántos minutos avisa que un pedido está demorado, y el volumen.

## 3. Abrir la pantalla en cada TV

**La forma simple, igual que Cocina:** en la mini PC entrar al panel con un usuario que tenga permiso de Pedidos y elegir **Pizzería** o **Parrilla** en el menú. Queda registrado ese usuario.

**La forma automática (opcional):** la TV abre sola al prender la PC, sin usuario ni clave, y solo puede tocar su sector:

1. Conectarla a la TV por HDMI y a internet.
2. Copiar `scripts/instalar-tv.ps1` y ejecutar: `powershell -ExecutionPolicy Bypass -File .\instalar-tv.ps1 -Url https://DIRECCION-DEL-SISTEMA`
3. En el panel, **Sectores y TV > Pantallas > Nueva pantalla**: ponerle nombre y elegir qué muestra. Aparece un código de 6 números que dura 15 minutos.
4. En la mini PC, abrir "TV Pizzeria Sergio" del Escritorio y tocar el código con el mouse.
5. Reiniciar la mini PC y comprobar que la TV abre sola. Para eso Windows tiene que iniciar sesión sin pedir clave.

Repetir en cada TV. Si una PC maneja dos TV, correr el instalador otra vez con `-Numero 2`; esa pantalla se vincula con su propio código.

## 4. Opciones

Todas están en la dirección del sistema terminada en `/admin/sectores`. Para volver a la pantalla Cocina, apagar **Usar las TV por sector**.

**Expedición viene apagada:** cuando terminan todos los sectores, el pedido se entrega desde Pedidos. Si alguien va a armar los pedidos con su propia pantalla, se prende con "Usar la pantalla Expedición".

## Uso diario

- **Sector:** INICIAR al empezar y PEDIDO LISTO al terminar. Si se tocó por error, "Todavía no está listo".
- El pedido sigue a la vista hasta que terminan todos los sectores, y 5 minutos más.
- **Expedición (si está prendida):** COMENZAR ARMADO (cada uno toca su nombre), CONFIRMAR PEDIDO COMPLETO y ENTREGAR.
- Los de Autoservicio llegan a las TV recién cuando se autorizan en Pedidos.
- Si se agrega algo a un pedido, vuelve a la TV que corresponde con un cartel amarillo que dice qué cambió.

## Si algo falla

| Qué se ve | Qué hacer |
| --- | --- |
| SIN CONEXIÓN en rojo | Revisar internet. Vuelve sola y recupera todo. |
| Pide un código | En Pantallas, tocar Código (o Vincular otra PC) y cargarlo. |
| No suena | Tocar Activar sonido y revisar el volumen de la TV y el del panel. |
| Muestra otro sector | En Pantallas, editarla y elegir el sector. Cambia sola. |
| Nada de esto alcanza | Apagar "Usar las TV por sector" y seguir con la pantalla Cocina. |
