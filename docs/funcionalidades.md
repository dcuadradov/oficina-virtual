# Qué hace el sistema

Inventario de todo lo que se puede hacer en el portal, en lenguaje de negocio. Sirve como primera lectura para alguien que entra al proyecto: primero entender el producto, después el código.

Portal interno del equipo comercial de MD English (programa de inglés para profesionales de la salud). Todo gira alrededor del **lead**: entra, se gestiona, se le agenda un pitch, se le presenta el programa y se le envía una propuesta.

---

## 1. Entrar al sistema

- Se entra con la cuenta de Google corporativa (`@mdenglish.us`); cualquier otro correo queda bloqueado.
- Se puede entrar solo si el usuario está activo y tiene módulos asignados; si no, ve una pantalla de acceso no autorizado.
- Al entrar se elige el módulo con el que se va a trabajar.
- Se puede cerrar sesión desde el inicio o desde el tablero.

Hoy hay dos módulos construidos: **Operación Comercial** y **CMS Blog página WEB MD**. En el inicio aparecen también Finanzas y Administración, pero todavía no tienen pantalla.

El CMS solo lo ven quienes tienen `modulo_id = cms` en `usuarios_modulos`. Desde ahí se crean y publican los artículos del blog público (mdenglish.us). El sitio público lee solo los publicados; el portal también guarda borradores y pausados.

---

## 2. Crear leads

- Se puede crear un lead a mano, llenando un formulario.
- Se puede cargar muchos leads de una sola vez subiendo un Excel o CSV.
- Se puede elegir entre distintos formularios de creación, según cómo esté configurado el módulo.
- Los campos del formulario no están fijos en el código: se configuran desde la base, así que se pueden agregar o quitar preguntas sin tocar la app.
- Se puede registrar el teléfono con el código de país correspondiente, y el sistema valida que el número tenga la cantidad de dígitos de ese país.
- En la carga uno a uno, encima del teléfono se elige si el lead se identifica con número o con usuario de WhatsApp. Si es usuario, no se pide el número. Eso sale en `tiene_usuario_whatsapp` (true o false) y `usuario_whatsapp`; el resto del formulario viaja igual. El Excel masivo sigue siendo solo por teléfono.

---

## 3. Encontrar leads

- Se puede buscar por nombre, correo, teléfono, país, etapa o ID de tarjeta. Si el teléfono se escribe con espacios, guiones o paréntesis, encuentra el número guardado pegado: `+57 317 358 8591` coincide con `+573173588591`. Un nombre no se trata como teléfono.
- Se puede filtrar por uno o varios meses, por una o varias semanas comerciales (martes a lunes) o por días. En meses y en semanas se marcan los que interesan y se pulsa **Consultar**: hasta ese clic la lista no cambia, y si se cierra el menú sin pulsarlo, lo marcado se descarta. **Todos los meses**, **Todos los periodos** y la X limpian al momento. En el calendario, el primer clic marca el inicio y el segundo el fin; si los dos clics caen en el mismo día, entra solo ese día. Meses o semanas seguidos se consultan como un solo tramo. Si se deja uno sin marcar en medio, ese hueco no entra.
- Se puede elegir si esa fecha corresponde a la creación del lead o a su última actualización.
- En **Actualización**, Matrícula no usa la última edición del lead: el chip y el listado cuentan cuándo el lead **entró por primera vez** a esa fase (`historial.created_at`), y solo si hoy sigue en Matrícula. Un comentario o un cambio de tag ya no mueve la matrícula de periodo. Las demás etapas siguen usando la última actualización. **Creación** no cambia.
- Se puede filtrar por fuente, tag, referido y categoría de seguimiento.
- En **Categoría seguimiento** se puede escribir para ir filtrando la lista al momento (no distingue mayúsculas ni tildes; también busca por la categoría padre). Si no hay coincidencias, muestra “Sin resultados”.
- En **Gestión** se puede filtrar por país del lead. Se pueden marcar varios: el lead entra si es de cualquiera de ellos, y ese resultado se sigue combinando con fuente, tag, comercial, fechas y el resto. La lista de países solo muestra los que tienen leads con los demás filtros activos, y al lado de cada uno va cuántos leads son. En el listado se puede escribir para buscar el país (no distingue mayúsculas ni tildes).
- En **Referido por** se puede escribir para ir filtrando la lista al momento (no distingue mayúsculas ni tildes). Si no hay coincidencias, muestra “Sin resultados”.
- Se puede filtrar por comercial dueño del lead (solo supervisores).
- Se puede filtrar por leads que llegaron con clase de cortesía.
- Se puede filtrar por tipo de gestión de WhatsApp: los que se atienden por Respond.io y los que se atienden desde el WhatsApp del comercial.
- Se puede filtrar por los que tienen novedades sin leer, los que tienen ventana de WhatsApp abierta y los que tienen recordatorio activo.
- Se puede limpiar todos los filtros de un golpe.
- Si se baja por la página y el header tapa los filtros, esos mismos filtros se meten en el header para poder cambiarlos sin volver arriba. El menú que se abre desde ahí es uno solo y filtra igual que el de arriba.
- Al entrar a Gestión, el total de leads y el conteo de cada etapa salen de la base, sin descargar la lista completa. Esos números respetan fecha, comercial, tag, fuente, país, referido, búsqueda, WhatsApp, nuevos, hot, EMDI y gestión de WhatsApp. La categoría de seguimiento sigue cruzando los comentarios.
- En **Gestión** hay dos botones: **Copiar teléfonos** y **Copiar correos**. Cada uno abre su recuadro y usa todos los leads que cumplen los filtros, no solo la página visible. En el recuadro van los contactos únicos y los leads: por ejemplo `12 correos · 41 leads`, porque varios leads pueden compartir el mismo correo o el mismo número. La consulta va de a 1.000 y se detiene a los 15.000 para no recargar el portal.
- **Copiar teléfonos** muestra el ícono de teléfono, el conteo y el botón **Copiar**. El teléfono sale internacional y pegado, por ejemplo +573173588591.
- **Copiar correos** tiene alto fijo. El correo sale listo para pegar en el campo Para de Gmail. No entra el comodín `notiene@mail.com`.
- En **Copiar correos** hay que poner el asunto: se escribe uno nuevo o se elige uno ya enviado. El listado de asuntos se abre encima del recuadro. El botón es **Generar seguimiento** y queda apagado mientras el asunto esté vacío.
- Al pulsar **Generar seguimiento** se copian los correos que faltan y, en cada lead de ese envío, se crea un seguimiento `CE.` con el texto `Se envió correo con el asunto "XXXX"`. En el portal el asunto se ve entre comillas. El asunto queda también en `asunto_correo`.
- Si se elige un asunto ya enviado y a algunos leads ya se les registró ese mismo asunto, el recuadro dice cuántos leads filtró la búsqueda, cuántos ya lo recibieron, y que al pulsar Generar seguimiento se excluyen para no reenviar el mismo correo. Los correos que se copian pueden ser menos que esos leads, porque el portapapeles no repite un mismo correo. El seguimiento se crea por lead. Después de generar, ese aviso se oculta y solo queda el mensaje de éxito. El cruce mira el lead, la sigla `CE.` y `asunto_correo`. Si ya lo recibieron todos, **Generar seguimiento** no se activa. El comentario va por lead; el portapapeles sigue con correos únicos.

---

## 4. La tabla de leads (el día a día)

- Se puede ver todos los leads con su etapa actual y el último seguimiento que les hicieron, sin abrir cada ficha. Ese preview usa el mismo detalle que la ficha: categoría, y si hay siglas de mensaje, llamada y/o correo, `(MNC. - LNC. - CE.)` delante del texto. Si no cabe, se corta con puntos suspensivos.
- Se puede ordenar por columnas, por ejemplo por fecha de última actualización.
- Se puede filtrar por etapa del embudo con chips agrupados (gestión, pitch, matrícula, etc.).
- Se puede separar los que están sin gestionar de los que ya se gestionaron.
- Se puede ver a qué leads se les puede escribir por WhatsApp, porque el sistema muestra si la ventana de 24 horas sigue abierta y cuánto le queda.
- Se puede marcar un lead como HOT, y filtrar solo por esos.
- Se puede filtrar los que no tienen ningún seguimiento todavía.
- Se puede cambiar la etapa del lead desde la misma fila, y el cambio queda reflejado en Pipefy.
- Se puede abrir la conversación del lead en Respond.io, o crearle el contacto ahí mismo si todavía no existe.
- También se puede abrir la conversación con el lead desde la fila (isotipo verde). En el computador entra directo a WhatsApp Web, sin la página que pregunta si quieres abrir la aplicación. En el celular abre la app de WhatsApp. Si no hay teléfono, el botón no abre nada. Respond.io se queda al lado.
- Desde la fila se puede llamar al lead. Solo llama quien tiene la credencial de Telnyx en su usuario; si no hay teléfono, el botón no hace nada. Solo puede haber una llamada a la vez.
- Si el lead está en el ciclo de llamadas, debajo del nombre aparece el tag azul **Llamadas**, al lado del tag que ya tenía.
- Mientras dura la llamada, abajo a la derecha queda una tarjeta con el nombre, el teléfono, el estado y la duración. Si el ciclo no aplica a ese usuario, ahí se puede silenciar, colgar o volver a la ficha. Si el ciclo está encendido, la tarjeta deja silenciar, colgar y marcar **Contestó**, **No contestó**, **Buzón** o **Número errado**, y no se cierra sola al colgar. Al colgar, micrófono y colgar se quedan en su lugar, deshabilitados.
- Mientras el teléfono timbra, el comercial oye los pitos. Si la red manda el timbre real, se oye ese; si no, suena el tono de la oficina. El audio no espera a que contesten o entre el buzón.
- En Chrome de computador, al pulsar **Llamar**, **Iniciar modo llamada**, **Intentar otra vez** o **Reanudar modo llamada**, esa tarjeta sale en una ventanita. La del ciclo abre siempre del mismo tamaño y no se encoge ni se agranda al colgar o al pasar de lead. No hay botón para expandirla. La ventanita queda encima aunque se cambie de pestaña y muestra la tarjeta completa, también al colgar. **Contestó** abre la ficha y deja esa misma ventanita. En Gestión, **Volver** trae la oficina y cierra la ventanita. Si Chrome no puede abrirla, la tarjeta sigue abajo a la derecha. La X de la tarjeta, o cerrar esa ventanita, cancela el modo llamada y no deja otra tarjeta abajo a la derecha. Después de **Contestó**, si la llamada sigue, esa X no cierra: la ventanita se queda para colgar. Si ya colgó, cerrar la ventanita no deja otra tarjeta; el modo sigue pausado y **Reanudar modo llamada** queda a mano.
- Se puede indicar si ese lead se gestiona por Respond.io o por el WhatsApp personal del comercial.
- Se puede activar los recordatorios automáticos desde la fila, cuando la etapa lo permite.
- Se puede seleccionar varias filas y marcarlas como leídas o no leídas en bloque.
- Se puede volver a marcar un lead como no revisado, para que no se pierda.
- Se puede compartir el enlace directo a un lead para que otra persona lo abra en su propio portal.
- La tabla se refresca sola cada 30 segundos, así que no hay que recargar para ver lo nuevo.
- Los resultados salen paginados de 50 en 50.

---

## 5. Ficha del lead

- Se puede abrir la ficha completa haciendo clic en la fila, sin salir de la tabla.
- Se puede ver de un vistazo nombre, país, ocupación, tag y etapa.
- Se puede corregir el nombre ahí mismo.
- Se puede cambiar la etapa desde la ficha.
- Se puede editar toda la información del lead: contacto, ocupación, motivación, nivel de inglés, especialidad, plan de pago y demás. Igual que en la creación, estos campos se configuran desde la base.
- Se puede reasignar el lead a otro comercial, y al elegir se ve quién está conectado y quién no.
- Se puede copiar los datos del lead al portapapeles.
- Se puede escribirle por WhatsApp desde la ficha, con el contador de la ventana de 24 horas a la vista.
- Desde la ficha también se puede abrir la conversación con el lead, igual que en la tabla: WhatsApp Web en el computador y la app en el celular.
- Desde la ficha también se puede llamar, con el mismo botón y la misma tarjeta de la tabla.
- Cuando el lead ya está listo para agendar, aparece un aviso con el link de agenda del comercial asignado.
- Cuando el lead ya tiene pitch agendado, aparece la fecha y el link de la reunión.
- Se puede pedir un resumen del lead hecho con inteligencia artificial, y volverlo a generar cuando haya información nueva.
- Al abrir la ficha, el lead queda marcado como revisado automáticamente.
- En Historial, al lado de Fase de finalizado, está **Seguimiento telefónico**. Si el lead no tiene ciclo, esa pestaña queda apagada. Ahí se ve si sigue en seguimiento o por qué salió, y cada llamada del ciclo.
- En Historial, la última pestaña es **Timeline**: muestra en qué punto del embudo va el lead y qué fases le faltan. Si la fase actual no tiene timeline configurado, lo dice.

---

## 6. Seguimientos

- Se puede ver todo el historial de seguimientos como una conversación, de lo más nuevo a lo más viejo.
- En la ficha, esa lista ocupa el alto libre de la tarjeta. El formulario para escribir queda abajo.
- Al entrar a Seguimiento, la lista muestra el último seguimiento, el más reciente. Si se sale de esa pestaña y se vuelve, también.
- Se puede filtrar los seguimientos por categoría.
- Se puede escribir un seguimiento nuevo eligiendo categoría. El detalle (texto libre) es opcional: con las siglas de llamada, mensaje y/o correo basta.
- Al crear un seguimiento hay que marcar el resultado de la llamada (LNC., LC., LA., LNE.), del mensaje de WhatsApp (MC., MNC., MA., MNE.) y/o del correo (`CE.`, correo enviado). LNE. y MNE. son número errado. Por defecto vienen MNC. y LNC.; el correo viene en N/A. Puede ser uno, dos o los tres; sin al menos uno no se guarda. Un seguimiento solo de correo no obliga a poner LNC. ni MNC. Si se marca `CE.`, hay que escribir el asunto; queda en `asunto_correo`. Si el detalle va vacío, el texto queda `Se envió correo con el asunto "XXXX"`.
- Esos resultados quedan en las columnas `llamada`, `mensaje`, `correo` y `asunto_correo` de `comentarios`. En el historial de la ficha y en la columna de seguimiento de la tabla el Detalle sale como `(MNC. - LNC.)` o `(CE.)` y, si hay texto, después el detalle. Si el comercial no escribió detalle, se muestran solo las siglas.
- Si el seguimiento nació de un Recordatorio, el Detalle también muestra esas siglas delante de la observación. Se leen de `recordatorios` cuando el comentario no las trae (el disparador de la base suele copiar solo el texto).
- Cada seguimiento que se escribe en el portal también queda registrado en Respond.io, para que quien atienda el chat lo vea.
- Los seguimientos quedan marcados según de dónde salieron: gestión normal, resultado de pitch o recordatorio.

---

## 7. Recordatorios que programa el comercial

- Se puede programar un recordatorio para volver a contactar al lead, con fecha, hora y, si hace falta, una nota del motivo. El detalle es opcional.
- Al programarlo también hay que marcar llamada, mensaje y/o correo, igual que en el seguimiento (por defecto MNC., LNC. y correo en N/A). Si se marca `CE.`, hay que escribir el asunto. Quedan en `llamada`, `mensaje`, `correo` y `asunto_correo` de `recordatorios`. El historial de Seguimiento (Detalle) y el historial de Recordatorio las muestran delante del texto / observación (o solas, si no hay nota), también en recordatorios que ya estaban guardados.
- Al programarlo, el lead queda marcado como gestionado.
- Se puede ver el historial de recordatorios con su estado: programado, vencido o cancelado.
- Se puede ver todos los recordatorios en un calendario, con colores distintos para los vencidos, los de hoy y los que vienen.
- Se puede abrir el lead directamente desde el calendario.

---

## 8. Llamadas

El ciclo nace apagado. Se enciende en la base, sin volver a publicar el portal:

```sql
update public.llamadas_config set activo = true where id = 1;
```

Mientras está apagado, la pestaña **Llamadas** avisa que el ciclo está apagado y las llamadas de Gestión siguen con la tarjeta de siempre.

- El ciclo se puede limitar a algunas comerciales. Si no hay lista, entra todo el equipo. Si hay lista, solo los leads de esas personas entran a la cola de **Llamadas**, y solo ellas ven esa cola. Quien puede ver todos sigue pudiendo mirarla. El resto llama desde Gestión con la tarjeta de siempre. Si un lead del ciclo se reasigna a alguien que no está en esa lista, sale del ciclo.
- El **Seguimiento regular** es la cola del ciclo. Primero van los del Día 0, del que llegó primero al que llegó después; después los del ciclo, por día y fecha de entrada. La tabla muestra por defecto los **Pendientes**: quien todavía falta llamar, incluido el segundo intento.
- El día de llegada es el Día 0: mañana 3 llamadas, tarde 2 y noche 1. Desde que entra, el lead lleva el tag **Llamadas** y el checkbox del ciclo. Al día siguiente pasa a Día 1.
- Si se cancela el modo y un lead quedó con un intento, al volver a iniciar el modo esa persona arranca en el segundo intento.
- Cada contacto tiene dos intentos. Si cualquiera de los dos queda como contestó, esa llamada de la jornada queda hecha y el lead sigue en el ciclo.
- El día se parte en tres jornadas: hasta las 11:30, de 11:30 a 4:30 pm y de 4:31 pm a 11:59 pm. Si se pasa la jornada, esa llamada se pierde. Si un lead del Día 0 llegó entre las 8:00 pm y las 11:59 pm, no se llamó esa noche y la jornada ya cerró, el historial muestra **Fuera de jornada**.
- En **Llamadas** hay dos colas. **Seguimiento regular** es el ciclo de siempre, con su **Iniciar modo llamada**. Al lado, **Crear lista** arma una **Lista personalizada**. Al elegir la tarjeta de una cola, abajo se listan solo sus leads. La tabla no deja llamar desde la fila. La última columna se llama **Contacto** y deja el isotipo de WhatsApp para abrir la conversación.
- **Crear lista** abre un modal para ponerle un nombre y elegir los filtros de Gestión. El modal no tiene buscador de leads. Cada lista queda de un comercial: si eres comercial, es tuya; si ves todos, hay que elegir a esa persona. En mes, periodo, etapa, tags, fuente, país y referido se pueden marcar varias opciones a la vez; el comercial, el día y Creación/Actualización son de a una. Cada menú tiene **Cancelar** y **Asociar**. **Asociar**, o un clic por fuera, deja lo marcado. **Cancelar** vuelve a lo que había al abrir ese menú. Mes, periodo y día se reemplazan entre sí. Los filtros se recortan entre ellos: cada opción y cada botón muestra entre paréntesis cuántos leads quedarían, y las que quedan en cero no salen, salvo que estén marcadas. Un menú no se recorta a sí mismo, para poder marcar otra opción. Con Actualización, los meses y periodos salen todos y sin cantidad. Un lead sin etapa, tag, fuente, país o referido cuenta en el total, pero no tiene opción en ese menú. Solo entran leads de ese comercial, con teléfono, que no estén en el ciclo de llamadas. Los leads del comercial y el ciclo se leen una vez por cada apertura del modal; si un lead entra al ciclo mientras está abierto, **Generar** lo deja fuera. **Cancelar** cierra sin guardar. **Generar** pide el nombre y congela esa foto, del lead más antiguo al más reciente. Mientras está apagado, al pasar el mouse o tocarlo dice qué falta: el nombre, el comercial o leads que cumplan los filtros.
- La lista personalizada no tiene Día 0, cupo ni cadencia: cada lead se llama dos veces y ahí termina. No mueve el contacto del ciclo. Se puede llamar en día hábil, aunque la jornada de mañana, tarde o noche ya haya cerrado. Si queda a medias, sigue al día siguiente. Al marcar el intento, la fila cambia al momento: el primero pasa a **Falta el segundo intento** y, con **Pendientes**, el lead sale cuando ya no falta llamarlo. El último seguimiento de esa fila también se pone al día. La búsqueda, el comercial y el estado filtran esa lista. El día y la jornada siguen siendo del ciclo. Si **Llamadas** avisa que falta el SQL de listas, hay que pegarlo en la base de staging y después en prod. Si las listas ya estaban y falta el nombre o dejar cada lista de un solo comercial, se pega `db/migrations/2026-12-29_llamadas_listas_comercial.sql`. Si ya está eso y falta caducar, se pega `db/migrations/2026-12-29_llamadas_listas_caducar.sql`.
- Solo hay una lista personalizada en curso por comercial. Mientras está activa, **Crear lista** no aparece. Cuando termina o se caduca, vuelve a aparecer. La tarjeta de la lista personalizada mantiene el alto de cuando hay una lista en curso. El contenido de esa tarjeta y el de **Seguimiento regular** quedan centrados. El historial y la cola de esa lista son de ese comercial.
- **Caducar lista** queda en la tarjeta de la lista en curso, debajo de **Iniciar modo llamada**, y también en el historial si esa lista sigue activa. Cierra la lista aunque falten leads. Queda en el historial y se puede crear otra. Si el modo llamada de esa lista está andando, primero hay que cancelarlo.
- **Historial de listas** se abre con el ícono al lado de **Lista personalizada**. Muestra las listas creadas, la más reciente primero, con su nombre, la fecha y cuántas veces se ha usado. Al generarla cuenta 1; cada **Volver a llamar** suma otra. Las listas de antes, sin nombre, aparecen como **Lista sin nombre**. Al elegir una se ven sus leads y el resultado. **Volver a llamar** reactiva esa lista desde cero, con todos sus leads y dos intentos nuevos. Si ya hay una lista en curso, primero hay que terminarla o caducarla.
- En la tarjeta, **Colgar** corta la llamada, marca el intento y pausa el modo. Abajo queda **Reanudar modo llamada**. **Cancelar modo llamada** está disponible mientras el modo sigue, también después de **Contestó**, antes y después de colgar. Hasta marcar un resultado, la X de la tarjeta hace lo mismo que **Cancelar modo llamada**. Si se cancela con una llamada en curso y todavía no había resultado, cuelga y deja `(LNC.) Se canceló el modo llamada`. Si ya se marcó **Contestó**, cancelar cuelga si hace falta y deja ese resultado. Si se cancela justo después de marcar un resultado (por ejemplo, **Buzón**), ese resultado queda guardado y no sale la siguiente llamada.
- **Contestó** no cuelga: marca el intento, pausa el modo y abre la ficha en Seguimiento. La ventanita de la llamada se queda abierta, la misma de todo el modo. El seguimiento lo crea el comercial. El lead sigue en el ciclo. Si después se guarda LC. o LA., no se suma otro intento. **Cancelar modo llamada** sigue disponible, también mientras se escribe el seguimiento. Si ya colgó, puede cerrar la ventanita: no queda otra tarjeta, y **Reanudar modo llamada** sigue disponible. Al pulsar **Reanudar modo llamada**, se llama al siguiente lead, haya contestado en el primer o en el segundo intento.
- **No contestó** cuelga, marca el intento, deja `(LNC.) Timbró, pero el usuario no contestó` y sigue solo al siguiente intento o al siguiente lead. **Buzón** hace lo mismo con `(LNC.) Buzón`. En el primer intento se crea el seguimiento; en el segundo se actualiza ese mismo comentario, y queda siempre lo del segundo intento.
- Si la llamada termina sola, sin que el comercial pulse nada, el sistema clasifica como antes: rechazada, ocupado o LNC, y el ciclo sigue. Si Telnyx dice que el número no existe, avisa para pulsar **Número errado**.
- Si Telnyx bloquea la llamada por la cuenta (por ejemplo, porque se llegó al límite de gasto diario), la tarjeta lo avisa, el modo se pausa y no se marca nada en el lead: ni seguimiento ni intento. **Reanudar modo llamada** vuelve a llamar a ese mismo lead. El límite se cambia en el perfil de salida de Telnyx y es aparte del saldo.
- Al pasar al siguiente intento o al siguiente lead, el modo espera a que esa llamada nueva termine. El cierre de la anterior no la corta.
- **Número errado** nunca lo pone el sistema solo: lo marca el comercial. Cuelga, deja `(LNE.) El número está errado`, el lead sale del ciclo y pasa a la fase de número errado.
- En Gestión no hay modo llamada. Tras clasificar, **Intentar otra vez** vuelve a llamar al mismo lead una sola vez. Si se cierra la tarjeta y se vuelve a abrir, otra vez hay dos intentos.
- Un lead puede entrar al ciclo aunque ya esté en una fase de cierre. Contestó, WhatsApp y el cambio de fase ya no lo sacan solos.
- Si el lead está en el ciclo, al crear un seguimiento o un recordatorio aparece **Seguir en el ciclo de llamadas**, marcado. Si se deja marcado, el lead sigue. Si se desmarca y se guarda, sale del ciclo y no vuelve a entrar. El checkbox solo se ve mientras el lead está dentro.
- El lead también sale si cumplió el día 15, si el número está errado o si se reasigna a alguien que no está en la lista de comerciales del ciclo.
- Se llama de lunes a sábado. El domingo no hay llamadas: si un día del ciclo cae domingo, se corre al lunes, sin juntar las llamadas de dos días. Un festivo sí es día de llamada.
- A las 00:01 de Colombia el motor arma el día: cierra lo que no se llamó ayer, avanza el ciclo y, por cada comercial, mete hasta el cupo (hoy 17) a seguimiento regular. Primero entran los del Día 0 anterior; si falta cupo, se completa con Gestionando de ese comercial. Los nuevos de hoy van aparte y no gastan ese cupo.
- Solo quien puede ver todos los leads elige comercial en Llamadas. Al cambiar de comercial, la cola se filtra al momento. La tabla del ciclo y la de la lista personalizada se actualizan solas cuando alguien sale de la cola.
- Un lead de hoy entra al ciclo al llegar, sin recargar la oficina. Si todavía no tenía teléfono o comercial, entra cuando eso queda listo. Mientras la OV está abierta, **Llamadas** sube el pendiente solo. Si el modo llamada de **Seguimiento regular** ya está andando, ese lead se suma a la cola sin cortar la llamada en curso, en el orden de siempre: Día 0, del que llegó primero al que llegó después. El contador de leads en cola sube. La lista personalizada no cambia: sigue siendo la foto de cuando se creó. Si **Llamadas** no encola sola a quien acaba de llegar, hay que pegar `db/migrations/2026-12-30_llamadas_nuevos_en_vivo.sql` en staging y después en prod.

Las reglas del ciclo (ventanas, cadencia, cupo, días de llamada, fases de relleno y la lista de comerciales) viven en tablas de configuración, no en el código. El cupo es por comercial. El relleno de seguimiento regular sigue tomando solo leads en Gestionando.

---

## 9. Recordatorios automáticos (Emdi)

- El sistema puede seguir contactando al lead solo, sin que el comercial escriba, cuando el lead está en etapas de maduración (perfilamiento, gestionando, pendiente de agenda).
- Se puede activar esa secuencia desde la tabla o desde la ficha.
- Se puede ver cuánto falta para que salga el próximo mensaje.
- Se puede previsualizar el mensaje exacto que va a recibir el lead, sea WhatsApp o correo.
- Se puede posponer el envío si el comercial ya habló con el lead por otro medio.
- Se puede ver el historial de todo lo que ya se le envió automáticamente, agrupado por etapa.
- Si el lead escribe antes de que salga el mensaje, el envío se reprograma.
- Se puede filtrar en la tabla los leads que tienen esta secuencia activa y los que no.

---

## 10. Pitch: agenda y resultados

- Se puede registrar el resultado del pitch: si asistió o no, y en qué terminó (matrícula, no matrícula, pago pendiente, posible matrícula, reprobado, interés futuro).
- Se puede registrar una reprogramación con su motivo.
- Se puede calificar el trabajo del setter que agendó ese pitch.
- Se puede corregir un resultado ya registrado.
- Al registrar el motivo de una no matrícula, el sistema crea el seguimiento o el recordatorio correspondiente, sin que haya que escribirlo aparte.
- Al registrar el resultado, la etapa del lead se mueve en Pipefy según lo que pasó.
- Si el lead no asistió y no reprogramó, el lead vuelve solo al setter.
- Se puede ver el historial de todos los pitches anteriores de ese lead.
- El lead recibe confirmación cuando queda agendado, y recordatorios antes de la reunión (24 horas, 2 horas y 10 minutos antes).
- Esos recordatorios se cancelan solos si el pitch se reprograma o si el lead cambia de etapa.

---

## 11. Presentación personalizada

Detalle técnico en [presentacion-personalizada.md](./presentacion-personalizada.md).

- Se puede abrir, desde la ficha del lead, una presentación de ventas para acompañar el pitch.
- Se puede recorrer las diapositivas con animaciones, y decidir en el momento si mostrar ejemplos clínicos, hacer los tests o saltarse tramos según cómo va la conversación.
- Se puede volver a cualquier diapositiva ya vista desde un menú lateral.
- Se puede avanzar con el teclado, sin tener que apuntar con el mouse mientras se habla.
- Se puede ir llenando información durante la reunión: historial médico, confirmación clínica, embajadores y datos del lead (nombre, ocupación, edad, nivel de inglés).
- Se puede armar el presupuesto en vivo: valor total, bono y hasta cuatro opciones de plan.
- Se puede traer un plan del catálogo escribiendo su número, y el sistema completa inscripción, meses y cuota.
- Se puede autocompletar la modalidad de contado con un botón, que aplica el descuento Elite o Platinum según sea para una o dos personas.
- Se puede marcar cuál es el plan elegido por el lead.
- Se puede enviar el link de pago del plan elegido desde la misma presentación.
- Se puede enviar el contrato desde la diapositiva de embajadores.
- Todo lo que se llena queda como borrador; si se sale sin generar, se descarta y la próxima vez se arranca limpio.
- Se puede generar el resultado al final, agregando observaciones del asesor (opcionales, hasta 220 caracteres).
- Cada resultado generado queda como una versión numerada, y se puede volver a consultar cualquier versión anterior.

---

## 12. Lo que recibe el lead

- Se puede copiar un link para enviarle al lead una propuesta comercial en página web, con su nombre, sus planes y las observaciones del asesor.
- La propuesta cambia de formato sola según lo que se haya elegido: una versión para pago de contado y otra para las demás opciones de financiación.
- Si no se eligió ningún plan, la propuesta se envía igual, solo sin la sección de precios.
- El lead abre esos links sin necesidad de cuenta ni contraseña.
- Existe también un link para volver a ver la presentación tal como se le mostró en la reunión.

---

## 13. Notificaciones

- Se puede ver un contador de novedades en la campana del encabezado, con sonido cuando llega algo nuevo.
- Se puede recibir aviso cuando se asigna un lead nuevo o cuando le reasignan uno.
- Se puede filtrar las notificaciones por tipo y por si ya se revisaron.
- Se puede marcar varias como revisadas de una sola vez.
- Se puede abrir el lead directamente desde la notificación.
- Se puede seguir cargando notificaciones viejas bajando en la lista.
- El número de novedades también aparece en el título de la pestaña del navegador.

---

## 14. Métricas

**Pitch**

- Se puede ver diez indicadores: efectividad, asistencia, porcentaje de matrícula, no matrícula, pago pendiente, posible matrícula, reprobado, interés futuro, reprogramado y sin reprogramar. El número grande de Matrícula sigue siendo el resultado del pitch en la fecha del pitch. El de **Reales** es el mismo conteo que Gestión > Matrícula con Actualización: primera entrada a Matrícula en el historial, si el lead sigue ahí hoy.
- Al entrar, el calendario y los KPI usan el periodo en curso (martes a lunes). El chip de periodo se ve seleccionado, con la etiqueta Actual, para que se sepa qué se está filtrando. Ese default no se aplica a Gestión. Si se marcan varios meses o varias semanas y se pulsa **Consultar**, el calendario y los KPI respetan esos tramos y no rellenan el hueco. Cerrar el menú sin Consultar no cambia lo que se está viendo.
- Se puede ver los pitches en un calendario por día y hora, con color según cómo terminó cada uno.
- Se puede abrir el lead desde cualquier pitch del calendario.
- Se puede cruzar todo eso por profesión, género, edad, ciudad y país.
- Al cambiar entre Agenda, Agendamiento y Análisis, o al marcar motivos, canales y las pestañas del panel derecho, la pantalla se queda en el mismo lugar: no salta ni se recorre sola.

**Análisis post-pitch**

- Se puede analizar por qué no se cerraron las ventas, entrando en cascada desde la categoría del motivo hasta el detalle.
- Se puede hacer el mismo análisis sobre tres grupos: los que no fueron matrícula, los reprobados y los que sí se matricularon.
- A la derecha hay un solo panel con tres pestañas: Participación (torta), Tendencia (en el tiempo) y Leads (personas distintas que coinciden con el filtro). Lo que se marque en Motivos recorta las tres. Clic en un nombre abre la misma ficha que en Gestión.
- La tendencia usa los mismos cortes que el calendario: día en bloques de 2 horas, periodo por día, mes cada dos días.

**Agendamiento**

- Se puede ver el canal con el que se agendó el pitch (WhatsApp, Llamada, Correo) y filtrarlo.
- A la derecha, el mismo panel de tres pestañas: Participación, Tendencia por canal y Leads. Lo que se marque en Canal recorta las tres. Clic en un nombre abre la ficha del lead.

**Conversión**

- Se puede ver el embudo de conversión etapa por etapa, y abrir cualquier etapa para ver el detalle por comercial.
- Se puede ver cuántas matrículas hubo en el periodo, quién es el mejor y el peor convertidor, y cuánto se demora en promedio un lead en llegar a matrícula.
- Se puede comparar cuántos leads se le asignaron a cada comercial en el periodo.

---

## 15. Informes mensuales

Solo supervisores. Arranca en el mes en curso, ya marcado. Los filtros son independientes de Gestión, pero el mes, el periodo y el día usan la misma lógica: el mes toma el rango comercial configurado en Gestión (`config_meses`), no el mes calendario. Si octubre está parametrizado del 29 de septiembre al 2 de noviembre, Informe cuenta exactamente esas fechas y lo dice debajo del título, por ejemplo «Octubre 2026 cuenta 29 sep 2026 – 2 nov 2026». Se pueden marcar varios meses o varias semanas (martes a lunes) y se confirman con **Consultar**. El día puede ser uno solo o un rango de dos clics. Un hueco sin marcar no entra. También se puede filtrar por país (varios), por comercial, por ocupación, por tags (los mismos de Gestión), por fuente (de dónde llegó el lead: el mismo de Gestión y del gráfico de procedencia), por género, por rango de edad y por si la fecha es de creación o de actualización. Todos se concatenan: el lead entra si cumple todos los que estén marcados, y las listas se recortan con lo ya elegido. Si el campo viene vacío aparece como Sin ocupación, Sin tag, Sin fuente, Sin género o Sin dato. Los números de 2024 y 2025 están fijos y no se recortan con esos filtros.

- Leads creados en el mes.
- Fuentes de donde vienen los leads.
- Cómo se repartieron los leads entre comerciales.
- Leads por país, día por día. El % de cada país es su participación sobre el total de leads.
- No son médicos por país: leads del periodo cuyo último seguimiento (el más reciente entre `comentarios.categoria` y `recordatorios.categoria`) es exactamente «No es médico». El % de cada país es sobre Leads por país.
- Sin contacto por país: leads del periodo que hoy están en Sin contacto. El % de cada país es sobre Leads por país.
- Gestionando por país: leads del periodo que hoy están en Gestionando, Pendiente de agenda, Listo para agendar, Agendado, Interés futuro, Reprogramar, Posible matrícula o Pago pendiente. El % de cada país es sobre Leads por país.
- Pitch por país: leads que entraron a Pitch en el periodo (primera vez). El % de cada país es sobre Leads por país.
- Matrícula por país: leads del periodo que hoy están en Matrícula. El % de cada país es sobre Leads por país.
- Descartados por país: leads del periodo que hoy están en Descartado, No se matriculó, Matrícula caída, Dejó de contestar, MINDTAP o Datos de contacto errados. El % de cada país es sobre Leads por país. Tiene una pestaña extra **Motivo**, local de esa tabla: pie + lista del último seguimiento de esos descartados. El % de cada motivo es sobre los descartados del periodo (después del filtro de país), no sobre todos los leads. Si el último seguimiento no tiene categoría, entra en Sin categoría para que el pie sume 100%. Motivo no cambia las otras gráficas.

De No son médicos en adelante el % de cada país es sobre Leads por país, no sobre la tabla de arriba. Al lado del % va entre paréntesis cuántos leads de ese país hay en Leads por país, por ejemplo Colombia 101 32.4% (414). Esos porcentajes no suman 100%. Si un país no tiene leads, el % sale como —. Pitch cuenta la primera vez que el lead entró a esa fase en el periodo; Sin contacto, Gestionando, Matrícula y Descartados miran en qué etapa está hoy. No son médicos y el Motivo de Descartados miran el último seguimiento.

En esas siete gráficas hay dos pestañas y cambian juntas. **Periodo** es el día a día del mes, periodo o día marcado arriba. **Todos los meses** va de noviembre 2025 hasta hoy: el gráfico es mes a mes, máximo 12 meses (los más recientes), y la lista es el acumulado. Esa pestaña no usa el filtro de mes, periodo o día; país, comercial, ocupación, tags, fuente, género, edad y creación/actualización sí aplican. **Motivo** solo aparece en Descartados y no mueve las demás.

En las siete (Leads, No son médicos, Sin contacto, Gestionando, Pitch, Matrícula y Descartados) cada país tiene un checkbox, y arriba está **Todos**. Lo que se marque se combina en una sola serie y las siete gráficas se sincronizan. Un país es su línea; varios se suman. En las de funnel, **Periodo** muestra esa métrica junto a sus leads; **Todos los meses** pone barras de leads y la línea de % sobre esos leads. En Leads por país solo se ve el volumen combinado. La X del país (o desmarcar Todos) vuelve a la vista de siempre.

Si se baja por el Informe y el header tapa los filtros, esos mismos filtros se meten en el header para poder cambiarlos sin volver arriba.
- Leads por ocupación, día por día.
- Matrículas del mes, en histórico.
- Matrículas por ocupación.

---

## 16. Contacto

Tab después de Informe. Lo ven comercial y supervisor (como Métricas); el setter no. Si `puede_ver_todos` es true, hay selector de comercial; si es false, solo se ve lo propio. El comercial del filtro es **quién contactó**, no el dueño del lead.

Mide personas, no intentos. Tres seguimientos al mismo lead el mismo día son una persona. Si se contactó el lunes y el martes, cuenta dos: la semana y el mes son la suma de los días. Si cada seguimiento fue llamada y mensaje, hay 6 intentos y 3 seguimientos. La fecha es cuándo lo registraron (Colombia), no la fecha programada del recordatorio.

El resultado del día no es el último intento: gana el más cerca del agendamiento. Llamada: LA > LC > LNC > LNE. WhatsApp: MA > MC > MNC > MNE. LNE./MNE. son número errado: salen en un KPI y como cuarto tramo ámbar en las barras de Llamadas y WhatsApp. No cuentan como contestación, efectividad ni “no contestó”, y no entran al heatmap ni a las cubetas. Contestación y efectividad se calculan sin quienes solo tuvieron número errado.

Los números salen de `comentarios.llamada` / `comentarios.mensaje`. Si el recordatorio no dejó comentario con sigla, se usa `recordatorios`. Un seguimiento solo con `CE.` no entra en estas métricas. Un job a medianoche Colombia (`fn_contacto_materializar`, pg_cron 05:00 UTC) arma `contacto_intento` (cada intento con hora) y `contacto_diario` (la persona del día). Hay datos desde el 4 nov 2026, cuando nacieron las siglas.

Arriba: personas contactadas (persona × día: si el mismo lead se contactó tres días, cuenta 3), contestación, efectividad, número errado, agendamientos (si agendó por llamada y WhatsApp el mismo día cuenta 1; en la semana se suman los días) y seguimientos por persona. Luego las barras de llamada y WhatsApp (no contestaron, contestaron, efectivas, número errado), tres cubetas (1 / 2 / 3 o más seguimientos ese día, con su % de contestación) y un heatmap hora × día de la semana. Cada día tiene tres subfilas juntas: Contestaron, Agendaron y No contestaron, para ver si a las 13:00 contestan o solo es la hora en que llaman. Un filete y un fondo suave separan un día del siguiente. Toggle Llamada / WhatsApp / Ambos. El país y el comercial recortan el mapa. Clic en un tramo de Llamadas o WhatsApp abre las personas con las mismas columnas que Tiempo a contacto (creación, primer seguimiento del lead, sigla LNC./MC./etc., tiempo). Clic en una cubeta o una celda abre esas personas.

Los filtros son independientes de Gestión e Informe. Al entrar, el periodo en curso (semana martes a lunes) ya está marcado, igual que en Mis Pitch, para no cargar el mes entero. El chip se ve seleccionado, con la etiqueta Actual. Mes, periodo y día usan el mismo criterio que Gestión: varios meses o semanas, confirmados con **Consultar**, y un rango de días. País, ocupación, tags, fuente, género y edad recortan al lead. No hay toggle Creación/Actualización: la fecha es la del contacto.

Hay un filtro más, **Todos / Nuevos / En gestión**, al lado de Todos los días. Parte a las personas que se contactaron en el rango según `leads.created_at` (hora Colombia): Nuevos = creados en el mismo rango; En gestión = creados antes. En Nuevos aparece **Tiempo a contacto**: promedio hasta el primer seguimiento **después** de crear el lead, con hora y minuto reales del comentario (si el comentario no trae sigla, se heredan del recordatorio, pero la hora sigue siendo la del comentario). Solo entran leads creados entre las 9:00 y las 21:00 Colombia (un lead de las 2:00 no entra al promedio). Clic en esa tarjeta abre la lista de personas con hora de creación, hora del primer seguimiento (el comentario, no un recordatorio anterior ni el segundo intento), sigla (LNC. LC. LA. LNE. / MNC. MC. MA. MNE.) y cuánto tardó; primero los más lentos. Detalle técnico (tablas, job, backfill) en `docs/contacto.md`.

---

## 17. Quién ve qué

- En el celular, la fila de pestañas del tablero (Gestión, Llamadas, Mis Pitch y las que le toquen al rol) se desliza de lado. Las que no caben se alcanzan deslizando esa fila, y el resto de la página no se ensancha. En el computador se ven todas juntas.
- En el celular, los filtros de debajo de esas pestañas también quedan en una sola línea que se desliza, para que la tabla siga teniendo sitio. Al bajar por la página, esos filtros se suben al encabezado. En el computador se acomodan en sus filas.

| Rol | Alcance |
|-----|---------|
| Comercial | Solo sus leads. Sus propias métricas de conversión y su propia contactación. |
| Setter | Solo las etapas que le corresponden. En la agenda de pitch, los que él mismo agendó. Sin métricas, informes, Contacto ni Llamadas. |
| Supervisor | Todos los leads, filtro por comercial, asignaciones del equipo, informes mensuales y Contacto del equipo (quién contactó). Puede definir las fechas de inicio y fin de un mes comercial. |

---

## 18. Con qué se conecta

| Herramienta | Para qué |
|-------------|----------|
| Google | Inicio de sesión. |
| Pipefy | Etapas del lead. El portal las cambia y Pipefy queda sincronizado. |
| Respond.io | Conversaciones de WhatsApp, crear contactos, dejar registrados los seguimientos. |
| WhatsApp | Ventana de 24 horas, recordatorios automáticos y de pitch. |
| n8n | Orquesta todo lo que sale del portal hacia afuera (mensajes, cambios de etapa, resúmenes, token de llamada). |
| Telnyx | Llamadas de voz desde la tabla, la ficha, el ciclo de Llamadas y la lista personalizada. |
| Agenda del comercial | Link de booking para que el lead agende, y link de la reunión. |
| Link de pago | Se envía desde la presentación, con el plan elegido. |
| Contrato | Se envía desde la presentación. |
| Inteligencia artificial | Resumen del lead. |

---

## 19. Dos cosas que conviene saber desde el principio

**Casi toda la configuración vive en la base, no en el código.** Formularios, etapas, tags, tipos de notificación, catálogo de planes y el ciclo de llamadas salen de tablas de configuración. Por eso una funcionalidad puede "no aparecer" o "no hacer nada" en un ambiente solo porque falta una fila, sin que haya ningún error en el código.

**El portal casi no manda mensajes por sí mismo.** Avisos al lead, cambios de etapa y recordatorios pasan por automatizaciones externas. Si algo no llegó, el problema puede estar del otro lado y no en la app.

---

## 20. CMS del blog público

- Se entra desde el inicio, con la tarjeta **CMS Blog página WEB MD**.
- Se puede crear un artículo en borrador y publicarlo cuando esté listo.
- Se puede pausar un artículo publicado (deja de verse en la web) y reanudarlo.
- Se puede buscar por título y filtrar por estado, destacado y novedades.
- Cada artículo tiene banner 16:9 (recomendado 2560×1440), título, subtítulo, categoría, autor, fecha, cuerpo por bloques y marcas de destacado / novedades.
- En el cuerpo se pueden mezclar títulos, subtítulos, párrafos con enlace, listas, media a todo el ancho (16:9) y texto + media cuadrado (1:1).
- Se puede ver el performance de un artículo: visitas totales, últimos 7 y 30 días, únicos y una curva de 30 días.
- El sitio público no se edita desde WordPress: lee los publicados en Supabase. Detalle técnico en `docs/cms-blog.md`.

---

## 21. Lo que no existe hoy

- Exportar leads, métricas o informes a Excel, CSV o PDF.
- Chat de WhatsApp dentro del portal (por fuera se abre Respond.io, o WhatsApp: la app en el celular y WhatsApp Web en el computador).
- Administrar usuarios, roles, etapas o formularios desde la interfaz (se hace directo en la base).
- Módulos de Finanzas y Administración.
- El CMS no publica solo: el sitio mdenglish.us tiene que leer las tablas del blog.
