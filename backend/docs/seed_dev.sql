-- Datos de prueba opcionales para entorno local de desarrollo (Kamino)
-- Ejecutar manualmente si se requiere poblar catálogos iniciales

INSERT INTO terminal (nombre, ciudad, direccion) VALUES
    ('Terminal de Transporte de Pamplona', 'Pamplona', 'Calle 5 # 1-50'),
    ('Terminal de Transporte de Cúcuta', 'Cúcuta', 'Avenida 7 # 1N-30'),
    ('Terminal de Transporte de Bucaramanga', 'Bucaramanga', 'Transversal Metropolitana Km 2'),
    ('Terminal de Transporte Salitre', 'Bogotá', 'Diagonal 23 # 69A-55')
ON CONFLICT (nombre, ciudad) DO NOTHING;

INSERT INTO bus (numero, placa, capacidad, distribucion, estado) VALUES
    ('214', 'TPK-214', 40, '2+2', 'DISPONIBLE'),
    ('131', 'SXM-131', 40, '2+2', 'DISPONIBLE'),
    ('097', 'WFN-097', 40, '2+2', 'DISPONIBLE'),
    ('108', 'UVR-108', 40, '2+2', 'MANTENIMIENTO')
ON CONFLICT (numero) DO NOTHING;

INSERT INTO conductor (nombres, apellidos, documento, numero_licencia, telefono, estado) VALUES
    ('Carlos', 'Pérez', '1090100001', 'C2', '3001112233', TRUE),
    ('Marta', 'Gómez', '1090100002', 'C2', '3114445566', TRUE),
    ('Jorge', 'Díaz', '1090100003', 'C2', '3125556677', TRUE)
ON CONFLICT DO NOTHING;
