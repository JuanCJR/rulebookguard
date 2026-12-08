---
id: F-AGE-001
title: Agendar una orden con el cliente antes de despacharla
epic: KAN-441
actors: [Coordinador, Operador de mesa]
e2e: e2e/agendamiento.e2e.ts
preconditions:
  - id: P1
    description: El tipo de orden «Instalación» requiere agendamiento
    rules: [R-AGE-001]
steps:
  - id: S1
    actor: Coordinador
    screen: Bandeja › Nueva orden
    does: Crea una orden de instalación y la publica
    sees: La orden queda «Pendiente por agendar» y fuera de la cola «Por asignar»
    rules: [R-AGE-001]
    stories: [KAN-443]
    next: [S2, S5]
  - id: S2
    actor: Operador de mesa
    screen: Agendamiento
    does: Llama al cliente sin éxito y registra «No contactado»
    sees: La orden sigue en la lista con {intentos} intento
    rules: [R-AGE-002]
    stories: [KAN-444]
    next: [S3]
  - id: S3
    actor: Operador de mesa
    screen: Agendamiento › Registrar llamada
    does: Registra «Agendado» con el día y la ventana acordados
    sees: La capacidad de la zona para {día}, o la advertencia de capacidad completa
    rules: [R-AGE-002]
    stories: [KAN-445]
    next: [S4]
  - id: S4
    actor: Coordinador
    screen: Despacho
    does: Abre el tablero del día
    sees: La orden en la cola «Por asignar», con su ventana
    rules: [R-AGE-001]
    stories: [KAN-445]
  - id: S5
    actor: Coordinador
    screen: Bandeja › Ficha de la orden
    does: El cliente ya confirmó por otro medio; omite el agendamiento con una nota
    sees: La orden pasa a «Por asignar» y el historial muestra la omisión
    rules: [R-AGE-003]
    stories: [KAN-443]
    next: [S4]
---

# Agendar una orden con el cliente antes de despacharla

Una orden cuyo tipo requiere agendamiento no llega a Despacho hasta que la mesa acuerda con el cliente el día y la ventana, o hasta que alguien omite el agendamiento con una nota.
