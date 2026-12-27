"""Provision local workflow definitions independently of execution workers."""

CATALOGUE = "research_catalogue_v1"


def publish_research_workflows():
    """Use native publication and validation, without event or mail bindings."""
    from src.backend.services.concept_search_instance_retrieval_workflow_vontology_service import (
        bootstrap_canonical_concept_search_instance_retrieval_workflow,
    )
    from src.backend.services.entity_information_retrieval_workflow_vontology_service import (
        bootstrap_canonical_entity_information_retrieval_workflow,
    )
    from src.backend.services.paper_representation_workflow_vontology_service import (
        bootstrap_canonical_paper_representation_workflows,
    )

    published = set()
    for publish in (
        bootstrap_canonical_concept_search_instance_retrieval_workflow,
        bootstrap_canonical_entity_information_retrieval_workflow,
        bootstrap_canonical_paper_representation_workflows,
    ):
        result = publish()
        ids = result.get("workflow_ids")
        checks = result.get("validation_by_workflow_id") or {}
        if not result.get("success") or not ids or not all(
            checks.get(wid, {}).get("valid") for wid in ids
        ):
            raise RuntimeError(f"Local workflow validation failed in {publish.__name__}")
        published.update(ids)
    return sorted(published)


def install_research_catalogue(db, actor):
    """One migration per home, including homes created by earlier installers.

    The launcher serialises startup. Only record success after all families
    validate. Subsequent launches honour local edits and removals.
    """
    owner = {"_id": "owner", "actor": actor}
    profile = db.local_profile.find_one(owner) if db.name == "local_home" else None
    if not profile:
        raise RuntimeError("Expected a verified local home owner")
    if CATALOGUE in profile:
        return
    ids = publish_research_workflows()
    if not db.local_profile.update_one(owner, {"$set": {CATALOGUE: ids}}).matched_count:
        raise RuntimeError("Local home owner changed during catalogue setup")
