"""Template routes shared by interactive application launchers."""

from flask import abort, render_template

from ..services.feature_flags import get_expert_tabs_enabled


def install_tab_routes(app):
    @app.route("/chat_tab")
    def serve_chat_tab_route():
        """Serves the chat tab template."""
        return render_template("chat_tab.html")

    @app.route("/vontology_tab")
    def serve_vontology_tab_route():
        """Serves the vontology tab template."""
        if not get_expert_tabs_enabled():
            abort(404)
        return render_template("vontology_tab.html")

    @app.route("/import_export_tab")
    def serve_import_export_tab_route():
        """Serves the import/export tab template."""
        if not get_expert_tabs_enabled():
            abort(404)
        return render_template("import_export_tab.html")

    @app.route("/entity_tab")
    def serve_entity_tab_route():
        """Serves the entity tab template."""
        return render_template("entity_tab.html")

    @app.route("/annotation_tab")
    def serve_annotation_tab_route():
        """Serves the annotation demo tab template."""
        if not get_expert_tabs_enabled():
            abort(404)
        return render_template("annotation_tab.html")

    @app.route("/settings_tab")
    def serve_settings_tab_content_route():
        """Serves the settings tab content for AJAX loading."""
        return render_template("settings_tab.html")
