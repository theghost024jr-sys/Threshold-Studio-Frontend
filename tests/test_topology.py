from engine.structural import ProposalType,StructuralProposal
from engine.topology import *
def _state():
 a=TopologicalNode("a","f",1,NodeLifecycle.ACTIVE,("r",));b=TopologicalNode("b","f",1,NodeLifecycle.ACTIVE,("r",));r=Relationship("r","a","b",RelationshipKind.ORDINARY,.5,0,0);f=FlowerTopology("f",(1,2),("a","b"));return TopologyState(0,0,(a,b),(r,),(f,))
def _proposal(kind,**x):return StructuralProposal("p",kind,"a",.9,3,("e",),1,**x)
def test_anchor_commits_as_immutable_successor():
 r=evaluate_topology(_state(),(),TopologyContext(0,1))
 assert not r.committed
 from engine.structural import StructuralResult,StructuralRegime
 s=StructuralResult("a",1,1,StructuralRegime.STABLE,(),(),(_proposal(ProposalType.STRENGTHEN_TO_ANCHOR,relationship_id="r",target_id="b"),),None)
 r=evaluate_topology(_state(),(s,),TopologyContext(0,1));assert r.committed and r.resulting_state.version==1 and r.resulting_state.relationships[0].kind is RelationshipKind.ANCHOR
def test_stale_topology_context_cannot_overwrite_committed_state():
 import pytest
 with pytest.raises(ValueError,match="expected_version"):
  evaluate_topology(_state(),(),TopologyContext(1,1))
def test_collapse_commits_consistent_node_and_flower_membership():
 from engine.structural import StructuralResult,StructuralRegime
 prior=_state()
 collapse=_proposal(ProposalType.COLLAPSE_CANDIDATE)
 structural=StructuralResult("a",1,1,StructuralRegime.COLLAPSE_RISK,(),(),(collapse,),None)

 result=evaluate_topology(prior,(structural,),TopologyContext(0,1))

 assert result.committed
 assert result.accepted_proposals==("p",)
 assert not result.rejected_proposals
 assert not result.deferred_proposals
 assert result.resulting_state.version==1
 assert result.resulting_state.world_tick==1
 collapsed=result.resulting_state.nodes[0]
 assert collapsed.node_id=="a"
 assert collapsed.lifecycle is NodeLifecycle.COLLAPSED
 assert collapsed.flower_id is None
 assert collapsed.orbit_id is None
 assert collapsed.relationship_ids==("r",)
 assert result.resulting_state.flowers[0].node_ids==("b",)
 assert result.resulting_state.relationships==prior.relationships
 assert len(result.events)==1
 event=result.events[0]
 assert event.event_type is TopologyEventType.NODE_COLLAPSED
 assert event.prior_version==0
 assert event.resulting_version==1
 assert event.world_tick==1
 assert event.subjects==("a",)
 assert event.supporting_proposals==("p",)
 assert result.resulting_state.committed_event_ids==(event.event_id,)
 assert prior.nodes[0].lifecycle is NodeLifecycle.ACTIVE
 assert prior.flowers[0].node_ids==("a","b")
def test_collapse_rejects_missing_flower_membership():
 from engine.structural import StructuralResult,StructuralRegime
 prior=TopologyState(0,0,(TopologicalNode("a",None,None,NodeLifecycle.ACTIVE),),(),(FlowerTopology("f",(1,),()),))
 structural=StructuralResult("a",1,1,StructuralRegime.COLLAPSE_RISK,(),(),(_proposal(ProposalType.COLLAPSE_CANDIDATE),),None)

 result=evaluate_topology(prior,(structural,),TopologyContext(0,1))

 assert not result.committed
 assert result.resulting_state==prior
 assert not result.events
 assert len(result.rejected_proposals)==1
 assert result.rejected_proposals[0].decision is TopologyDecision.REJECT
 assert result.rejected_proposals[0].reason=="invalid collapse membership"
