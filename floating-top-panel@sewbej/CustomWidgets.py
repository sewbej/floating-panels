#!/usr/bin/python3

import math

from JsonSettingsWidgets import *
from gi.repository import Gtk, GLib


class LabeledScale(SettingsWidget):
    """
    A horizontal scale with a description above it and short labels at its left and right ends.

    JSON keys used (all in the widget's entry in settings-schema.json):
        description  - text shown above the scale
        min, max     - range of the scale
        step         - step size (default 1)
        default      - default value (also read by the settings system)
        left-label   - text at the left end (optional)
        right-label  - text at the right end (optional)
        tooltip      - tooltip for the label and the scale (optional)
        show-value   - true to draw the current value next to the scale (optional, default false)
    """

    def __init__(self, info, key, settings):
        SettingsWidget.__init__(self)

        self.key = key
        self.settings = settings
        self.info = info
        self.timer = None

        mini = info["min"]
        maxi = info["max"]
        step = info.get("step", 1)

        self.set_orientation(Gtk.Orientation.VERTICAL)
        self.set_spacing(4)

        self.label = Gtk.Label.new(info["description"])
        self.label.set_halign(Gtk.Align.CENTER)

        self.content_widget = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, mini, maxi, step)
        self.content_widget.set_draw_value(bool(info.get("show-value", False)))
        self.content_widget.set_value_pos(Gtk.PositionType.RIGHT)
        if step % 1 == 0:
            self.content_widget.set_digits(0)
            self.content_widget.set_round_digits(0)
        self.content_widget.set_value(info["value"])

        for fraction in (0.25, 0.5, 0.75):
            self.content_widget.add_mark(mini + (maxi - mini) * fraction, Gtk.PositionType.TOP, None)

        self.left_label = self.make_small_label(info.get("left-label", ""))
        self.right_label = self.make_small_label(info.get("right-label", ""))

        hbox = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=10)
        hbox.pack_start(self.left_label, False, False, 0)
        hbox.pack_start(self.content_widget, True, True, 0)
        hbox.pack_start(self.right_label, False, False, 0)

        self.pack_start(self.label, False, False, 0)
        self.pack_start(hbox, False, False, 0)

        if "tooltip" in info:
            self.label.set_tooltip_text(info["tooltip"])
            self.content_widget.set_tooltip_text(info["tooltip"])

        self.content_widget.connect("value-changed", self.apply_later)
        settings.listen(key, self.on_key_value_changed)

    def make_small_label(self, text):
        label = Gtk.Label()
        label.set_markup('<span size="small" style="italic">{}</span>'.format(GLib.markup_escape_text(text)))
        return label

    def on_key_value_changed(self, key, value):
        if self.content_widget.get_value() != value:
            self.content_widget.set_value(value)

    def apply_later(self, *args):
        if self.timer:
            GLib.source_remove(self.timer)
        self.timer = GLib.timeout_add(300, self.apply)

    def apply(self):
        self.settings.set_value(self.key, self.content_widget.get_value())
        self.timer = None
        return False
