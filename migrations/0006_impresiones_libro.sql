-- Cada impresión del libro entero de la Biblioteca: número correlativo por parroquia, fecha y quien imprimió.
CREATE TABLE impresiones_libro (
  parroquia TEXT NOT NULL,
  n INTEGER NOT NULL,
  cuando TEXT NOT NULL,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (parroquia, n)
);
