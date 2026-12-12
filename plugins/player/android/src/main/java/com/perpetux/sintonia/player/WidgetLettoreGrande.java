package com.perpetux.sintonia.player;

/** Widget 4×2 del mini lettore: stessa logica di WidgetLettore, copertina grande. */
public class WidgetLettoreGrande extends WidgetLettore {
    @Override protected int layout() { return R.layout.widget_lettore_grande; }
    @Override protected int dimCop() { return 288; }
}
