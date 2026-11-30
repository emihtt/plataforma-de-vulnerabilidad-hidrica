# Espejos de agua con Sentinel-2, 2019 y 2026 · Nota metodológica 0.1

Versión 0.1 · 30 de noviembre de 2026 · Equipo de Agua y territorio · Licencia CC BY 4.0

## 1. Pregunta y decisión

La capa «Espejos de agua (exploratorio)» del prototipo Agua y territorio cuenta los espejos de agua de 0.2 ha
o más de febrero a abril de 2019 y de 2026 por unidad hidrográfica, con su superficie. La nota documenta el método, la exactitud y la decisión de publicación (§8).

## 2. Definición del producto

Un espejo de agua es un polígono de 0.2 ha o más donde la mediana de febrero a abril del índice de agua de
diferencia normalizada modificado (MNDWI; Xu, 2006) supera −0.2. El producto es una tabla por unidad con el
número de espejos y su superficie en 2019 y en 2026, sin polígonos individuales, más la superficie mensual
del embalse de Valle de Bravo. Las unidades son una regional de 1 339 361 ha y 11 microcuencas de HydroBASINS
(niveles 6 y 12; Lehner y Grill, 2013).

## 3. Insumos

Sentinel-2 nivel 2A (`COPERNICUS/S2_SR_HARMONIZED`, Google Earth Engine): bandas B3 (10 m) y B11 (20 m) y capa
de clasificación de escena (SCL), con 167 escenas de febrero a abril de 2019 y 162 de 2026. Cuerpos de agua
del Continuo Nacional Topográfico 1:50 000, serie III (INEGI). Almacenamiento de la presa Valle de Bravo
(Conagua).

## 4. Procedimiento

1. Escenas con menos de 15 % de nubes por gránulo, enmascaradas con las clases 0, 1, 3, 8, 9, 10 y 11 de la
   SCL; MNDWI = (B3 − B11) / (B3 + B11) y mediana del periodo.
2. Umbral de −0.2, elegido entre 0, −0.1, −0.2 y −0.3 con el MNDWI dentro de los cuerpos de agua del INEGI.
3. Polígonos con conectividad de cuatro vecinos y 0.2 ha o más: 1685 (9519.4 ha) en 2019 y 1823 (9438.4 ha)
   en 2026.
4. Una limpieza posterior retiró polígonos completos: 892 de 2019 (576.0 ha) y 1004 de 2026 (722.4 ha,
   entre ellos 5 de nieve a más de 4500 m). Quedan 793 espejos (8943.4 ha) en 2019 y 819
   (8716.0 ha) en 2026, asignados a la unidad que contiene su centroide.
5. Embalse: polígono del INEGI ampliado 250 m, mediana mensual de las escenas con hasta 10 % de nubes en ese
   polígono, MNDWI ≥ −0.2 a 20 m, conectividad de ocho vecinos y polígonos de 0.2 ha o más, sin la limpieza del
   paso 4.

## 5. Ajustes por temporada, año base y relieve

Los dos periodos caen en la temporada seca: de junio a octubre cae el 91.8 % de la lluvia anual de Valle de
Bravo (normales 1991-2020 de ERA5). El embalse estaba al 86.8-93.2 % de su capacidad en esas ventanas de 2019
y al 82.0-90.3 % en febrero y abril de 2026 (Conagua). La línea base es 2019 porque de febrero a abril de
2017 hay 28 escenas. No se enmascararon la pendiente ni las sombras del relieve.

## 6. Validación

**Embalse.** En 88 meses, de enero de 2019 a octubre de 2026, la superficie mensual del embalse sigue al
almacenamiento promedio mensual de Conagua: r = 0.981 (Pearson), ρ = 0.986 (Spearman) y residuo absoluto
mediano de 18.4 ha.

**Espejos de agua.** Se interpretaron a ciegas 300 píxeles de un muestreo aleatorio estratificado (200 en
2026 y 100 en 2019, la mitad en agua del mapa) con imágenes de alta resolución con fecha de Google Earth Pro o
Esri World Imagery Wayback, de noviembre a mayo y a no más de 12 meses del periodo. Los estratos separan el
tamaño del espejo, los espejos de un solo año y el resto de la unidad regional. Los píxeles sin imagen se reemplazaron con una reserva de 60. En 2019 faltó imagen en 49 de 120 y la reserva no
alcanzó: quedaron 11 píxeles en espejos de 1 ha o más, que reúnen el 97 % del agua del mapa de ese año. Las
estimaciones siguen a Olofsson et al. (2014) y Stehman (2014).

| Intervalo de 95 % entre paréntesis | 2019 (71 píxeles) | 2026 (200 píxeles) |
|---|---|---|
| Exactitud global | 99.87 % (99.71–100) | 99.97 % (99.93–100) |
| Exactitud de usuario, agua | 81.1 % (57.8–100) | 95.3 % (90.0–100) |
| Exactitud de productor, agua | 99.4 % (98.9–99.8) | 99.6 % (99.4–99.7) |
| Superficie de agua estimada | 7296 ha (5217–9376) | 8339 ha (7873–8804) |
| Superficie de agua del mapa, en UTM 14N | 8940 ha | 8713 ha |

Tenían agua en la referencia 36 de 50 píxeles de espejos de 2026 menores de 1 ha y 48 de 50 de los de 1 ha o
más; en 2019, 11 de 20 y 9 de 11. Sin agua en el mapa pero dentro de un espejo del otro
año, la tenían 16 de 50 píxeles en 2026 y 8 de 20 en 2019; en el resto de la unidad regional, ninguno (0 de
50 y 0 de 20). Los errores se concentran en los espejos menores de 1 ha y en los de un solo año.

## 7. Límites y errores esperables

- La banda B11 tiene 20 m: un espejo de 0.2 ha cubre unos cinco píxeles de 20 m, y el 78 % de los espejos mide
  menos de 1 ha (621 de 793 en 2019 y 635 de 819 en 2026).
- La diferencia observada entre 2019 y 2026 es en parte error de clasificación (§6), y los intervalos de la
  superficie estimada de los dos años se traslapan: la muestra no determina el signo del cambio de la superficie de agua. La diferencia no indica causa ni legalidad.
- La exactitud de productor y la superficie estimada dependen de que ningún píxel del resto de la unidad
  regional, el 99.3 % de su superficie, tuviera agua: uno solo entre los 50 de 2026 equivaldría a unas
  26 600 ha no detectadas, incertidumbre que los intervalos no incluyen.

- La muestra casi no mide la omisión que pudo causar el paso 4 del §4: el 98 % de la superficie retirada en
  2019 y el 97 % de la de 2026 quedan en el resto de la unidad regional; de los 8 píxeles de 2026 en polígonos
  retirados, 7 no tenían agua.
- El agua cubierta por vegetación no se detecta y no hubo verificación en campo.

## 8. Nivel de confianza y comunicación

La regla se fijó antes de la validación: la capa se publica como «exploratorio», agregada por unidad, solo si
en los dos años la exactitud de usuario del agua es de al menos 85 % y la de productor de al menos 80 %, con
las estimaciones puntuales. En 2026 se cumple (95.3 % y 99.6 %); en 2019 no (81.1 %), así que la capa de
espejos de agua no se publica en el prototipo.

## 9. Referencias

- INEGI. *Continuo Nacional Topográfico, escala 1:50 000, serie III 2013-2018*, cuerpos de agua.
- Lehner, B. y Grill, G. (2013). *Hydrol. Process.*, 27(15), 2171-2186. https://doi.org/10.1002/hyp.9740
- Olofsson, P. et al. (2014). *Remote Sens. Environ.*, 148, 42-57. https://doi.org/10.1016/j.rse.2014.02.015
- Stehman, S. V. (2014). *Int. J. Remote Sens.*, 35(13), 4923-4939. https://doi.org/10.1080/01431161.2014.930207
- Xu, H. (2006). *Int. J. Remote Sens.*, 27, 3025-3033. https://doi.org/10.1080/01431160600589179

Datos: Copernicus Sentinel-2 (ESA), INEGI, HydroSHEDS, Conagua y Open-Meteo (ERA5), con sus licencias de uso.
