---
id: F-TKT-001
title: Atender un caso a distancia con un ticket
epic: KAN-453
actors: [Atención al cliente, Operador de mesa]
preconditions:
  - id: P1
    description: El tipo de servicio «REPARACION» está marcado de mesa de control
    rules: [R-TKT-006]
steps:
  - id: S1
    actor: Atención al cliente
    screen: Tickets › Nuevo ticket
    does: Carga cliente, categoría y descripción y crea el ticket
    sees: «Ticket {número} creado», «Abierto» y asignado a quien lo creó
    rules: [R-TKT-001]
    stories: [KAN-455]
    next: [S2]
  - id: S2
    actor: Operador de mesa
    screen: Tickets › Bandeja › Ticket
    does: Abre el ticket desde la bandeja y elige «Asignarme»
    sees: «Ticket {número} asignado a {operador}»
    rules: [R-TKT-002]
    stories: [KAN-456]
    next: [S3]
  - id: S3
    actor: Operador de mesa
    screen: Ticket › Actividad
    does: Comenta lo que intentó a distancia
    sees: El comentario en la actividad del ticket
    rules: [R-TKT-003]
    stories: [KAN-480]
    next: [S4, S5]
  - id: S4
    actor: Operador de mesa
    screen: Ticket › Derivar a orden
    does: Deriva el ticket a una orden precargada y la publica
    sees: La orden precargada; después, el ticket «Derivado a orden» con {número de orden}
    rules: [R-TKT-004, R-TKT-005]
    stories: [KAN-458]
  - id: S5
    actor: Operador de mesa
    screen: Ticket › Resolver
    does: Resuelve el caso a distancia con una nota
    sees: «Ticket {número} resuelto» y sin acciones de cierre
    rules: [R-TKT-003]
    stories: [KAN-457]
---

# Atender un caso a distancia con un ticket

Un caso que la mesa de control atiende a distancia vive como ticket: alguien lo abre, la mesa lo toma y comenta, y lo cierra resolviéndolo o convirtiéndolo en una orden.
