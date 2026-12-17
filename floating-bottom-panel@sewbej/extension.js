const UUID = "floating-bottom-panel@sewbej";

const Gettext = imports.gettext;
const GLib = imports.gi.GLib;
const Gio = imports.gi.Gio;
const Meta = imports.gi.Meta;
const Main = imports.ui.main;
const Panel = imports.ui.panel;
const Settings = imports.ui.settings;
const St = imports.gi.St;
const Util = imports.misc.util;
const SignalManager = imports.misc.signalManager;
const Tweener = imports.ui.tweener;

let Filter, Policies, PanelSize;

const EASINGS_IN = {
	"smooth": "easeOutCubic",
	"elastic": "easeOutElastic",
	"springy": cubicBezier(0, 1.9, 0.9, 1.9),
	"detachment": easeDetachment,
	"bounce": "easeOutBounce"
};

const EASINGS_OUT = {
	"smooth": "easeOutCubic",
	"momentum": cubicBezier(0.9, -1.9, 0.9, -0.9),
	"slide": cubicBezier(1, 0.1, 0.8, 1),
	"delayed": "easeInOutElastic",
	"bounce": "easeOutBounce"
};

const EXIT_PADDING = {
	"oxygen": 2,
	"pane": 3,
	"semabe": 0,
	"mint-y": 0,
	"plexi": 0,
	"tempered": 0
};

const EXIT_PADDING_SIDE = {
	"oxygen": 2,
	"pane": 4,
	"semabe": 0,
	"mint-y": 0,
	"plexi": 0,
	"tempered": 0
};

const ELASTIC_SPLIT = "easeOutCubic";
const DETACHMENT_SPLIT = cubicBezier(0.16, 1, 0.16, 1);

if (typeof require !== "undefined") {
	Filter = require("./filter");
	Policies = require("./policies");
	PanelSize = require("./panel-size");
} else {
	const Self = imports.ui.extensionSystem.extensions[UUID];
	Filter = Self.filter;
	Policies = Self.policies;
	PanelSize = Self["panel-size"];
}

function _(str) {
	let custom = Gettext.dgettext(UUID, str);
	return custom !== str ? custom : Gettext.gettext(str);
}

function MyExtension(meta) {
	this._init(meta);
}

MyExtension.prototype = {
	_init: function(meta) {
		this.meta = meta;
		
		this._signals = new SignalManager.SignalManager(null);
		this._windowRestores = new Map();
		this._panelHeightUpdateId = 0;
		this._panel_status = new Map();
		
		this._panel_original_style = new Map();
		this._panel_tweens = new Map();
		
		this._filter = new Filter.PanelFilter();
		this.policy = new Policies.MaximizedPolicy(this);
		this.settings = new Settings.ExtensionSettings(this, meta.uuid);
		
		this.settings.bind("panel-style", "panel_style", this.on_settings_changed.bind(this));
		this.settings.bind("background-gradient-start", "background_gradient_start", this.on_settings_changed_color.bind(this));
		this.settings.bind("background-gradient-end", "background_gradient_end", this.on_settings_changed_color.bind(this));
		this.settings.bind("border-color", "border_color", this.on_settings_changed_color.bind(this));
		this.settings.bind("panel-theme", "panel_theme", this.on_settings_changed.bind(this));
		this.settings.bind("panel-theme-predefined-mint-y", "panel_theme_predefined_minty", this.on_settings_changed.bind(this));
		this.settings.bind("panel-theme-predefined-semabe", "panel_theme_predefined_semabe", this.on_settings_changed.bind(this));
		this.settings.bind("panel-theme-predefined-oxygen", "panel_theme_predefined_oxygen", this.on_settings_changed_predefined_oxygen.bind(this));
		this.settings.bind("panel-theme-predefined-pane", "panel_theme_predefined_pane", this.on_settings_changed_predefined_pane.bind(this));
		this.settings.bind("panel-theme-predefined-plexi", "panel_theme_predefined_plexi", this.on_settings_changed_predefined_plexi.bind(this));
		this.settings.bind("panel-theme-predefined-tempered", "panel_theme_predefined_tempered", this.on_settings_changed_predefined_tempered.bind(this));
		this.settings.bind("border-radius", "border_radius", this.on_settings_changed_radius.bind(this));
		this.settings.bind("applet-custom", "applet_custom", this.on_settings_changed_custom_applet.bind(this));
		this.settings.bind("border-radius-applet", "border_radius_applet", this.on_settings_changed_radius_applet.bind(this));
		this.settings.bind("padding-applet", "padding_applet", this.on_settings_changed_padding_applet.bind(this));
		this.settings.bind("margin-applet", "margin_applet", this.on_settings_changed_margin_applet.bind(this));
		this.settings.bind("vertical-margin-applet", "vertical_margin_applet", this.on_settings_changed_vertical_margin_applet.bind(this));
		this.settings.bind("border-width", "border_width", this.on_settings_changed_border_width.bind(this));
		this.settings.bind("panel-shadow", "panel_shadow", this.on_settings_changed_shadow.bind(this));
		this.settings.bind("gap-size", "gapSize", this.on_settings_changed.bind(this));
		this.settings.bind("window-maximized", "enablePanelSize", this.on_window_maximized_changed.bind(this));
		this.settings.bind("animation-enable", "enableAnimation", null);
		this.settings.bind("easing-in", "easing_in", null);
		this.settings.bind("easing-out", "easing_out", null);
		
		this.panel_height = this.settings.getValue("panel-height");
		this.opacity_level = this.settings.getValue("opacity-level");
		this.animation_time_in = this.settings.getValue("animation-time-in");
		this.animation_time_out = this.settings.getValue("animation-time-out");
		
		this._classname = this._build_classname();
		
		Gettext.bindtextdomain(
			meta.uuid,
			GLib.get_home_dir() + "/.local/share/locale"
		);
		
		PanelSize.init(this.settings);
	},
	
	_build_classname: function() {
		let isCustomTheme =
			this.panel_theme &&
			this.panel_theme.includes("custom");
		
		let isMintTheme =
			this.panel_theme &&
			this.panel_theme.includes("mint-y");
		
		let isSemabeTheme =
			this.panel_theme &&
			this.panel_theme.includes("semabe");
		
		let isOxygenTheme =
			this.panel_theme &&
			this.panel_theme.includes("oxygen");
		
		let isPaneTheme =
			this.panel_theme &&
			this.panel_theme.includes("pane");
		
		let isPlexiTheme =
			this.panel_theme &&
			this.panel_theme.includes("plexi");
		
		let isTemperedTheme =
			this.panel_theme &&
			this.panel_theme.includes("tempered");
		
		if (isCustomTheme) {
			return this.panel_style + this.panel_theme + "-sewbej";
		} else if (isMintTheme) {
			return this.panel_style + "-" + this.panel_theme + "-" + this.panel_theme_predefined_minty + "-sewbej";
		} else if (isSemabeTheme) {
			return this.panel_style + "-" + this.panel_theme + "-" + this.panel_theme_predefined_semabe + "-sewbej";
		} else if (isOxygenTheme || isPaneTheme || isPlexiTheme || isTemperedTheme) {
			return this.panel_style + "-" + this.panel_theme + "-predefined-sewbej";
		}
	},
	
	// --------------------------------------------------
	// Enable / Disable / Destroy
	// --------------------------------------------------
	enable: function() {
		this._update_filter();
		if (this._signals) {
			this._signals.disconnectAllSignals();
			if (this.enablePanelSize && Meta.is_wayland_compositor()) {
				// Run before the handlers that update the panel style and height.
				this._signals.connect(global.window_manager, "size-change",
					this._on_wayland_size_change, this);
			}
		}
		
		if (this.policy)
			this.policy.enable();
		
		if (PanelSize && PanelSize.setPanelHeight)
			PanelSize.setPanelHeight(this.panel_height);
		
		if (this.enablePanelSize && PanelSize && PanelSize.enable)
			PanelSize.enable(() => this._windowRestores.size > 0 || this._panelHeightUpdateId !== 0);
		
		if (this._signals) {
			this._signals.connect(
				Main.layoutManager,
				"monitors-changed",
				this.on_monitors_changed,
				this
			);
			
			this._signals.connect(
				this.settings,
				"changed::panel-height",
				this.on_panel_height_changed,
				this
			);
			
			this._signals.connect(
				this.settings,
				"changed::opacity-level",
				this.on_settings_changed_opacity,
				this
			);
			
		}
	},
	
	disable: function() {
		if (this._panelHeightUpdateId) {
			GLib.source_remove(this._panelHeightUpdateId);
			this._panelHeightUpdateId = 0;
		}
		this._stop_all_tweens();
		Main.getPanels().forEach(p => {
			this.set_floating(p, false, true);
		});
		
		this._panel_status.clear();
		this._panel_original_style.clear();
		
		if (this.policy)
			this.policy.disable();
		
		if (PanelSize && PanelSize.disable)
			PanelSize.disable();
		
		if (this._signals)
			this._signals.disconnectAllSignals();
		for (const cancelRestore of this._windowRestores.values())
			cancelRestore();
	},
	
	destroy: function() {
		this.disable();
		
		if (this.settings) {
			this.settings.finalize();
			this.settings = null;
		}
		
		if (this._signals) {
			this._signals.disconnectAllSignals();
			this._signals = null;
		}
		
		this._panel_status.clear();
		this._panel_original_style.clear();
		
		this.policy = null;
		this._filter = null;
	},
	
	// --------------------------------------------------
	// floating Logic
	// --------------------------------------------------
	_on_wayland_size_change: function(wm, actor, change) {
		if (change !== Meta.SizeChange.UNMAXIMIZE)
			return;
		
		const win = actor?.get_meta_window();
		if (!win || this._windowRestores.has(win))
			return;
		
		let idleId = 0;
		let timeoutId = 0;
		let transition = null;
		let transitionId = 0;
		const cancelRestore = () => {
			this._windowRestores.delete(win);
			win.disconnect(sizeChangedId);
			win.disconnect(unmanagedId);
			if (timeoutId)
				GLib.source_remove(timeoutId);
			if (idleId)
				GLib.source_remove(idleId);
			if (transitionId)
				transition.disconnect(transitionId);
		};
		
		const queuePanelUpdate = (waitForAnimation = false) => {
			if (idleId)
				GLib.source_remove(idleId);
			// Cinnamon starts the actor's resize animation after MetaWindow::size-changed.
			idleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
				idleId = 0;
				if (waitForAnimation) {
					transition = actor.get_transition("scale-x") || actor.get_transition("scale-y") ||
						actor.get_transition("translation-x") || actor.get_transition("translation-y");
					if (transition) {
						transitionId = transition.connect("stopped", () => queuePanelUpdate());
						return GLib.SOURCE_REMOVE;
					}
				}
				cancelRestore();
				if (this._windowRestores.size === 0) {
					if (this._panelHeightUpdateId)
						GLib.source_remove(this._panelHeightUpdateId);
					
					this._panelHeightUpdateId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 75, () => {
						this._panelHeightUpdateId = 0;
						if (this._windowRestores.size > 0)
							return GLib.SOURCE_REMOVE;
						
						PanelSize.updatePanelHeights();
						this._panel_tweens.forEach(tween => tween.startPending?.());
						return GLib.SOURCE_REMOVE;
					});
					
					this.on_state_change(-1);
				}
				return GLib.SOURCE_REMOVE;
			});
		};
		
		const sizeChangedId = win.connect("size-changed", () => {
			if (!timeoutId)
				return;
			GLib.source_remove(timeoutId);
			timeoutId = 0;
			queuePanelUpdate(true);
		});
		const unmanagedId = win.connect("unmanaged", () => queuePanelUpdate());
		this._windowRestores.set(win, cancelRestore);
		
		// A client can keep the same size or fail to respond.
		timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
			timeoutId = 0;
			queuePanelUpdate();
			return GLib.SOURCE_REMOVE;
		});
	},
	
	on_state_change: function(monitor) {
		if (this._windowRestores.size > 0)
			return;
		
		this._filter.for_each_panel(panel => {
			this.set_floating(
				panel,
				this.policy.is_floating(panel)
			);
		}, monitor);
	},
	
	_gap_style: function(gap, exiting, gap2, gapB, ExtraGapAnim = 1) {
		const full = Number(this.gapSize) || 0;
		
		if (!this.enableAnimation || !this.enablePanelSize) {
			gap = full;
			gap2 = undefined;
			gapB = undefined;
		}
		
		const side = (gap2 === undefined) ? gap : gap2;
		const detachmentGap = (gapB === undefined) ? gap : gapB;
		const exitPad = EXIT_PADDING[this.panel_theme] ?? 0;
		const exitPadSide = EXIT_PADDING_SIDE[this.panel_theme] ?? 0;
		const bottom = exiting ? exitPad : gap;
		const top = exiting ? exitPad : Math.round(Math.max(0, full - Math.max(0, detachmentGap)) * ExtraGapAnim);
		const paddingmargin = exiting ? `
        padding-top:${top}px;
        padding-left:${exitPadSide}px;
        padding-right:${exitPadSide}px;
        padding-bottom:${bottom}px;
        margin-left:${side}px;
        margin-right:${side}px;
        ` : `
        padding:${top}px ${side}px ${bottom}px ${side}px;`;
		return paddingmargin
	},
	
	_get_anim_seconds: function(exiting) {
		this.animation_time_in = this.settings.getValue("animation-time-in");
		this.animation_time_out = this.settings.getValue("animation-time-out");
		
		const raw = Number(
			exiting ? this.animation_time_out : this.animation_time_in
		);
		let ms = Math.abs(raw);
		
		if (!exiting && this.easing_in === "elastic")
			ms *= 2;
		
		if (!exiting && this.easing_in === "detachment")
			ms *= 1.3;
		
		if (!exiting && this.easing_in === "smooth")
			ms *= 0.6;
		
		if (exiting && this.easing_out === "bounce")
			ms *= 1.6;
		
		if (exiting && this.easing_out === "delayed")
			ms *= 1.6;
		
		return (isFinite(ms) && ms > 0) ? ms / 1000 : 0;
	},
	
	_get_easing: function(exiting) {
		if (exiting)
			return EASINGS_OUT[this.easing_out] || EASINGS_OUT["smooth"];
		
		return EASINGS_IN[this.easing_in] || EASINGS_IN["smooth"];
	},
	
	_stop_tween: function(id) {
		const state = this._panel_tweens.get(id);
		if (!state)
			return null;
		
		Tweener.removeTweens(state);
		this._panel_tweens.delete(id);
		return Math.round(state.gap);
	},
	
	_stop_all_tweens: function() {
		this._panel_tweens.forEach(state => Tweener.removeTweens(state));
		this._panel_tweens.clear();
	},
	
	_animate_gap: function(panel, from, to, exiting, onDone) {
		const id = panel.panelId;
		this._stop_tween(id);
		
		const time = this._get_anim_seconds(exiting);
		
		if (!this.enableAnimation || !this.enablePanelSize || time <= 0 || from === to) {
			panel.actor.set_style(this._gap_style(to, exiting, to, to));
			if (onDone)
				onDone();
			return;
		}
		
		const splitElastic = !exiting && this.easing_in === "elastic";
		const splitDetachment = !exiting && this.easing_in === "detachment";
		const panelExtraGap = !exiting ? (PanelSize.getFloatInExtraGap?.(id) ?? 0) : 0;
		const ExtraGapAnim = to > 0 ? 1 + panelExtraGap / to : 1;
		
		const state = {
			gap: from,
			gap2: from,
			gapB: from,
			splitElastic: splitElastic,
			exiting: exiting
		};
		
		this._panel_tweens.set(id, state);
		panel.actor.set_style(this._gap_style(from, exiting, from, from, ExtraGapAnim));
		
		const apply = () => {
			const g = Math.max(0, Math.round(state.gap));
			const g2 = state.splitElastic ? Math.max(0, Math.round(state.gap2)) : g;
			const gb = splitDetachment ? state.gapB : state.gap;
			
			panel.actor.set_style(this._gap_style(g, exiting, g2, gb, ExtraGapAnim));
		};
		
		if (splitElastic) {
			Tweener.addTween(state, {
				gap2: to,
				time: time,
				transition: ELASTIC_SPLIT
			});
		}
		
		if (splitDetachment) {
			Tweener.addTween(state, {
				gapB: to,
				time: time,
				transition: DETACHMENT_SPLIT
			});
		}
		
		Tweener.addTween(state, {
			gap: to,
			time: time,
			transition: this._get_easing(exiting),
			onUpdate: apply,
			onComplete: () => {
				this._panel_tweens.delete(id);
				panel.actor.set_style(this._gap_style(to, exiting, to, to));
				if (onDone)
					onDone();
			}
		});
	},
	
	_finish_exit: function(panel) {
		const id = panel.panelId;
		
		panel.actor.remove_style_class_name(this._classname);
		panel.actor.remove_style_class_name("floating-sewbej");
		panel.actor.remove_style_class_name("floating-sewbej-applet");
		
		if (this._panel_original_style.has(id)) {
			const originalStyle =
				this._panel_original_style.get(id);
			
			panel.actor.set_style(
				originalStyle !== undefined ? originalStyle : null
			);
			
			this._panel_original_style.delete(id);
		} else {
			panel.actor.set_style(null);
		}
		
		this._panel_status.set(id, false);
	},
	
	set_floating: function(panel, floating, immediate) {
		const id = panel.panelId;
		const currentStatus = this._panel_status.get(id) === true;
		const hasOriginalStyle = this._panel_original_style.has(id);
		
		if (!floating && !currentStatus && !hasOriginalStyle)
			return;
		
		if (floating) {
			if (currentStatus) {
				if (!this._panel_tweens.has(id))
					panel.actor.set_style(this._gap_style(this.gapSize));
				return;
			}
			
			if (!hasOriginalStyle) {
				this._panel_original_style.set(id, panel.actor.get_style());
			}
			
			panel.actor.add_style_class_name(this._classname);
			panel.actor.add_style_class_name("floating-sewbej");
			this._panel_status.set(id, true);
			
			const from = this._stop_tween(id) ?? 0;
			const start = () => {
				panel.actor.add_style_class_name("floating-sewbej-applet");
				this._animate_gap(panel, from, this.gapSize, false, null);
			};
			
			if (this._panelHeightUpdateId) {
				this._panel_tweens.set(id, {
					gap: from,
					startPending: start
				});
				return;
			}
			
			start();
			return;
		}
		
		panel.actor.remove_style_class_name("floating-sewbej-applet");
		const running = this._panel_tweens.get(id);
		
		if (immediate) {
			this._stop_tween(id);
			this._finish_exit(panel);
			return;
		}
		
		if (running && running.exiting)
			return;
		
		this._panel_status.set(id, false);
		
		panel.actor.remove_style_class_name(this._classname);
		panel.actor.remove_style_class_name("floating-sewbej");
		
		const from = this._stop_tween(id) ?? this.gapSize;
		
		this._animate_gap(
			panel,
			from,
			0,
			true,
			() => this._finish_exit(panel)
		);
	},
	
	_update_filter: function() {
		this._filter.remove(Panel.PanelLoc.top);
		this._filter.remove(Panel.PanelLoc.right);
		this._filter.add(Panel.PanelLoc.bottom);
		this._filter.remove(Panel.PanelLoc.left);
	},
	
	// --------------------------------------------------
	// Settings change callbacks
	// --------------------------------------------------
	on_settings_changed: function() {
		Main.getPanels().forEach(p => {
			this.set_floating(p, false, true);
		});
		
		this._classname = this._build_classname();
		
		this._update_filter();
		this.on_state_change(-1);
	},
	
	on_settings_changed_color: function() {
		this.runPythonScriptColor();
	},
	
	on_settings_changed_predefined_oxygen: function() {
		this.runPythonScriptPredefinedOxygen();
	},
	
	on_settings_changed_predefined_pane: function() {
		this.runPythonScriptPredefinedPane();
	},
	
	on_settings_changed_predefined_plexi: function() {
		this.runPythonScriptPredefinedPlexi();
	},
	
	on_settings_changed_predefined_tempered: function() {
		this.runPythonScriptPredefinedTempered();
	},
	
	on_settings_changed_radius: function() {
		this.runPythonScriptRadius();
	},
	
	on_settings_changed_custom_applet: function() {
		if (!this.applet_custom) {
			this.runPythonScriptCustomApplet();
		} else {
			this.runPythonScriptAppletStyles();
		}
	},
	
	on_settings_changed_radius_applet: function() {
		this.runPythonScriptRadiusApplet();
	},
	
	on_settings_changed_padding_applet: function() {
		this.runPythonScriptPaddingApplet();
	},
	
	on_settings_changed_margin_applet: function() {
		this.runPythonScriptMarginApplet();
	},
	
	on_settings_changed_vertical_margin_applet: function() {
		this.runPythonScriptVerticalMarginApplet();
	},
	
	on_settings_changed_border_width: function() {
		this.runPythonScriptBorderWidth();
	},
	
	on_settings_changed_shadow: function() {
		this.runPythonScriptShadow();
	},
	
	on_settings_changed_opacity: function() {
		this.runPythonScriptopacity();
	},
	
	on_panel_height_changed: function() {
		this.panel_height = this.settings.getValue("panel-height");
		
		global.log(
			`floating-bottom-panel: panel-height = ${this.panel_height}`
		);
		
		Util.spawnCommandLine(
			`cinnamon-dbus-command ReloadXlet ${this.meta.uuid} EXTENSION`
		);
	},
	
	on_window_maximized_changed: function() {
		global.log(
			`floating-bottom-panel: window-maximized = ${this.enablePanelSize}`
		);
		
		Util.spawnCommandLine(
			`cinnamon-dbus-command ReloadXlet ${this.meta.uuid} EXTENSION`
		);
	},
	
	// --------------------------------------------------
	// Generic Python runner
	// --------------------------------------------------
	_runPythonScript: function(scriptName, args = []) {
		try {
			const homeDir = GLib.get_home_dir();
			
			const scriptPath =
				`${homeDir}/.local/share/cinnamon/extensions/` +
				`${UUID}/${scriptName}`;
			
			const scriptFile =
				Gio.File.new_for_path(scriptPath);
			
			if (!scriptFile.query_exists(null)) {
				Main.notifyError(
					"Floating Panels",
					`Script not found:\n${scriptPath}`
				);
				return;
			}
			
			const proc = Gio.Subprocess.new(
				[
					"/usr/bin/python3",
					scriptPath,
					...args
				],
				Gio.SubprocessFlags.STDOUT_SILENCE |
				Gio.SubprocessFlags.STDERR_SILENCE
			);
			
			proc.wait_check_async(null, (proc, res) => {
				try {
					proc.wait_check_finish(res);
				} catch (e) {
					global.logError(
						`[FLOATING PANEL] ` +
						`${scriptName}: ${e.message}`
					);
				}
			});
			
		} catch (e) {
			global.logError(
				`[FLOATING PANEL] ` +
				`Failed to run ${scriptName}: ${e.message}`
			);
		}
	},
	
	// --------------------------------------------------
	// Python scripts
	// --------------------------------------------------
	runPythonScriptColor: function() {
		const colors = [
			this.background_gradient_start ??
			"rgba(255,255,255,1.0)",
			
			this.background_gradient_end ??
			"rgba(255,255,255,1.0)",
			
			this.border_color ??
			"rgba(255,255,255,1.0)"
		];
		
		this._runPythonScript(
			"run_apply_custom_color.py",
			colors
		);
	},
	
	runPythonScriptShadow: function() {
		const args = [
			this.panel_shadow ??
			"rgba(255,255,255,1.0)"
		];
		
		this._runPythonScript(
			"run_apply_shadow_color.py",
			args
		);
	},
	
	runPythonScriptopacity: function() {
		this.opacity_level = this.settings.getValue("opacity-level");
		
		let val =
			this.opacity_level ?? "1);";
		
		if (
			typeof val === "number" ||
			(
				typeof val === "string" &&
				!val.endsWith(");")
			)
		) {
			val = `${val});`;
		}
		
		this._runPythonScript(
			"run_apply_opacity.py",
			[val]
		);
	},
	
	runPythonScriptPredefinedOxygen: function() {
		let val = this.panel_theme_predefined_oxygen ?? "steel";
		
		this._runPythonScript(
			"run_apply_oxygen_images.py",
			[String(val)]
		);
	},
	
	runPythonScriptPredefinedPane: function() {
		let val = this.panel_theme_predefined_pane ?? "steel";
		
		this._runPythonScript(
			"run_apply_pane_images.py",
			[String(val)]
		);
	},
	
	runPythonScriptPredefinedPlexi: function() {
		let val = this.panel_theme_predefined_plexi ?? "steel";
		
		this._runPythonScript(
			"run_apply_plexi_colors.py",
			[String(val)]
		);
	},
	
	runPythonScriptPredefinedTempered: function() {
		let val = this.panel_theme_predefined_tempered ?? "steel";
		
		this._runPythonScript(
			"run_apply_tempered_colors.py",
			[String(val)]
		);
	},
	
	runPythonScriptRadius: function() {
		let val =
			this.border_radius ?? "12px";
		
		if (
			typeof val === "number" ||
			(
				typeof val === "string" &&
				!val.endsWith("px")
			)
		) {
			val = `${val}px`;
		}
		
		this._runPythonScript(
			"run_apply_radius.py",
			[val]
		);
	},
	
	runPythonScriptCustomApplet: function() {
		let val = (this.applet_custom === true) ? "true" : "false";
		
		this._runPythonScript(
			"run_apply_applet_custom.py",
			[val]
		);
	},
	
	formatPxValue: function(val, defaultValue) {
		let result = val ?? defaultValue;
		if (typeof result === "number" || (typeof result === "string" && !result.endsWith("px"))) {
			return `${result}px`;
		}
		return result;
	},
	
	runPythonScriptAppletStyles: function() {
		let radius = this.formatPxValue(this.border_radius_applet, "8px");
		let padding = this.formatPxValue(this.padding_applet, "3px");
		let margin = this.formatPxValue(this.margin_applet, "1px");
		let vmargin = this.formatPxValue(this.vertical_margin_applet, "1px");
		
		this._runPythonScript(
			"run_apply_applet_styles.py",
			[radius, padding, margin, vmargin]
		);
	},
	
	runPythonScriptRadiusApplet: function() {
		let val =
			this.border_radius_applet ?? "8px";
		
		if (
			typeof val === "number" ||
			(
				typeof val === "string" &&
				!val.endsWith("px")
			)
		) {
			val = `${val}px`;
		}
		
		this._runPythonScript(
			"run_apply_radius_applet.py",
			[val]
		);
	},
	
	runPythonScriptPaddingApplet: function() {
		let val =
			this.padding_applet ?? "3px";
		
		if (
			typeof val === "number" ||
			(
				typeof val === "string" &&
				!val.endsWith("px")
			)
		) {
			val = `${val}px`;
		}
		
		this._runPythonScript(
			"run_apply_padding_applet.py",
			[val]
		);
	},
	
	runPythonScriptMarginApplet: function() {
		let val =
			this.margin_applet ?? "1px";
		
		if (
			typeof val === "number" ||
			(
				typeof val === "string" &&
				!val.endsWith("px")
			)
		) {
			val = `${val}px`;
		}
		
		this._runPythonScript(
			"run_apply_margin_applet.py",
			[val]
		);
	},
	
	runPythonScriptVerticalMarginApplet: function() {
		let val =
			this.vertical_margin_applet ?? "1px";
		
		if (
			typeof val === "number" ||
			(
				typeof val === "string" &&
				!val.endsWith("px")
			)
		) {
			val = `${val}px`;
		}
		
		this._runPythonScript(
			"run_apply_vertical_margin_applet.py",
			[val]
		);
	},
	
	runPythonScriptBorderWidth: function() {
		let val =
			this.border_width ?? "1px";
		
		if (
			typeof val === "number" ||
			(
				typeof val === "string" &&
				!val.endsWith("px")
			)
		) {
			val = `${val}px`;
		}
		
		this._runPythonScript(
			"run_apply_border_width.py",
			[val]
		);
	},
	
	// --------------------------------------------------
	// Monitor changes
	// --------------------------------------------------
	on_monitors_changed: function() {
		this._stop_all_tweens();
		Main.getPanels().forEach(p => {
			this.set_floating(p, false, true);
		});
		
		this._panel_status.clear();
		this._panel_original_style.clear();
		
		if (this.policy) {
			this.policy.disable();
			
			this.policy =
				new Policies.MaximizedPolicy(this);
			
			this.policy.enable();
		}
		
		this.on_state_change(-1);
	},
	
	launch_settings: function() {
		Util.spawnCommandLine(
			"xlet-settings extension " + this.meta.uuid
		);
	}
};

// ======================================================
//                  System Hooks
// ======================================================

var Callbacks = {
	btn_website_pressed: function() {
		Gio.app_info_launch_default_for_uri(
			"https://www.opendesktop.org/p/2225956",
			null
		);
	},
	
	btn_issue_pressed: function() {
		Gio.app_info_launch_default_for_uri(
			"https://github.com/sewbej/floating-panels/issues",
			null
		);
	},
	
	btn_donate_pressed: function() {
		Gio.app_info_launch_default_for_uri(
			"https://ko-fi.com/sewbej",
			null
		);
	},
};

let extension = null;

function init(metadata) {
	extension = new MyExtension(metadata);
}

function cubicBezier(x1, y1, x2, y2) {
	const cx = 3 * x1,
		bx = 3 * (x2 - x1) - cx,
		ax = 1 - cx - bx;
	const cy = 3 * y1,
		by = 3 * (y2 - y1) - cy,
		ay = 1 - cy - by;
	
	const sampleX = s => ((ax * s + bx) * s + cx) * s;
	const sampleY = s => ((ay * s + by) * s + cy) * s;
	
	const solve = x => {
		let lo = 0,
			hi = 1,
			s = x;
		for (let i = 0; i < 20; i++) {
			const v = sampleX(s);
			if (Math.abs(v - x) < 1e-5)
				break;
			if (v < x) lo = s;
			else hi = s;
			s = (lo + hi) / 2;
		}
		return s;
	};
	
	return function(t, b, c, d) {
		if (d <= 0)
			return b + c;
		const x = Math.min(1, Math.max(0, t / d));
		return b + c * sampleY(solve(x));
	};
}

function easeDetachment(t, b, c, d) {
	if (d <= 0)
		return b + c;
	
	const DELAY = 0.4; // delayed start
	const OSCILLATION = 0.4; // oscillation period: smaller = more oscillations
	const DAMPING = 5; // damping: lower = deeper and longer-lasting vibrations
	
	let x = Math.min(1, Math.max(0, t / d));
	x = (x - DELAY) / (1 - DELAY);
	
	if (x <= 0) return b;
	if (x >= 1) return b + c;
	
	return b + c * (Math.pow(2, -DAMPING * x) * Math.sin((x - OSCILLATION / 4) * (2 * Math.PI) / OSCILLATION) + 1);
}

function enable() {
	if (!extension)
		return;
	
	extension.enable();
	
	let boundCallbacks = {};
	
	Object.keys(Callbacks).forEach(k => {
		boundCallbacks[k] =
			Callbacks[k].bind(extension);
	});
	
	return boundCallbacks;
}

function disable() {
	if (extension) {
		extension.disable();
	}
}
