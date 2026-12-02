# Límites territoriales de El Salvador

`departamentos.geo.json` y `distritos.geo.json` son adaptaciones de [OCHA Field Information Services, El Salvador Subnational Administrative Boundaries, COD-AB v02](https://data.humdata.org/dataset/cod-ab-slv). HDX publica este paquete bajo [Creative Commons Atribución 3.0 OIG](https://creativecommons.org/licenses/by/3.0/igo/), y declara a GADM como fuente cartográfica de origen. Los archivos derivan de las capas `slv_admin1_em.geojson` y `slv_admin3_em.geojson` del paquete de HDX. La licencia indicada corresponde a esa publicación concreta.

La unión con los códigos se hizo por departamento, municipio y distrito usando el [catálogo censal del BCR](https://censo2024.bcr.gob.sv/wp-content/uploads/tablas-geoportal/2025/1104/TAB_VIV_AREA_2.pdf). Las seis variantes nominales de HDX se contrastaron con la [capa de distritos de la RMGIR](https://rmgir.proyectomesoamerica.org/server/rest/services/Hosted/DISTRITOS_EL_SALVADOR/FeatureServer/129). No se incorporan geometrías de la RMGIR.

| Variante HDX | Distrito BCR | Código BCR |
|---|---|---|
| Dolores | Villa Dolores | 090109 |
| San José Cancasque | Cancasque | 040327 |
| San José Las Flores | Las Flores | 040328 |
| San Rafael, San Miguel Oeste | San Rafael Oriente | 120318 |
| Delgado | Ciudad Delgado | 060119 |
| Santo Domingo, Sonsonate Centro | Santo Domingo de Guzmán | 030114 |

Se conservaron los 14 departamentos y los 262 distritos del catálogo. El embalse Cerrón Grande y los lagos de Ilopango, Coatepeque y Güija son cuatro registros de agua independientes en la capa distrital de HDX. Quedan fuera del selector.

Los datos están en WGS 84. Se conservaron los anillos y las adyacencias de cada capa. La simplificación de Douglas-Peucker se aplicó a arcos compartidos con tolerancia de 0.0007 grados y redondeo final a cinco decimales. Se restituyeron los arcos necesarios para evitar la pérdida de anillos y cambios de área superiores al 6 %. Las capas optimizadas conservan 35 y 291 anillos respectivamente, sin cruces propios detectados por la comprobación de segmentos. Son apropiadas para la navegación en el mapa de Explorar servicios.

La geometría se incluye en el bundle. Leaflet 1.9.4 se reutiliza bajo [BSD-2-Clause](../../components/profile/vendor/leaflet-LICENSE.txt). La vista Territorio muestra las capas vectoriales sin solicitar teselas externas.

## Puntos públicos de los marcadores

`puntos-distritos.json` contiene un punto representativo por código distrital en orden latitud, longitud. Cada punto se eligió en una cuadrícula de 25 × 25 sobre el polígono principal publicado, maximizando la distancia al borde entre los candidatos interiores. Se comprobó que los 262 puntos redondeados quedan dentro de su distrito y fuera de los huecos. Se comparten la fuente y la atribución de los GeoJSON.

Marcadores utiliza esos puntos para agrupar servicios por distrito y trabajador. La posición representa una zona aproximada de actividad. El distrito del centro o de una zona asignada puede cubrir solo parte de la actividad geográfica del servicio. Las bandas de distancia se refieren al centro registrado del servicio. La vista añade teselas de [OpenStreetMap](https://www.openstreetmap.org/copyright), con atribución visible y caché HTTP nativa. [Política de uso de teselas](https://operations.osmfoundation.org/policies/tiles/).

## Capa de calor

Calor usa las mismas agrupaciones y el mismo mapa base que Marcadores. El peso de cada punto es el número de trabajadores únicos del distrito. La escala permanece fija entre búsquedas y niveles de zoom. Sus referencias son 1, 5, 10 y 20 o más profesionales. A escala nacional pueden combinarse las intensidades de distritos cercanos. La mancha difuminada muestra concentración aproximada alrededor de puntos públicos y puede cruzar límites distritales.

La capa usa la distribución global local de [Leaflet.heat 1.0.0](https://github.com/Leaflet/Leaflet.heat), compatible con Leaflet 1.9.4. Incluye [simpleheat](https://github.com/mourner/simpleheat). Se conservan los avisos BSD-2-Clause de [Leaflet.heat](../../components/territorio/vendor/leaflet-heat-LICENSE.txt) y [simpleheat](../../components/territorio/vendor/simpleheat-LICENSE.txt).
