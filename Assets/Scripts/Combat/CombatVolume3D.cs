using System.Collections.Generic;
using Teorema3D.Core;
using UnityEngine;

namespace Teorema3D.Combat
{
    /// <summary>
    /// Volumetric 3D hitbox evaluated strictly while an AnimationEventClip3D is in its Active window.
    /// Enforces hit-once-per-swing semantics across arbitrary framerates.
    /// </summary>
    public class CombatVolume3D : MonoBehaviour
    {
        public Transform SocketOrigin;
        public LayerMask TargetLayers = ~0;

        private readonly HashSet<GameObject> _hitThisSwing = new HashSet<GameObject>();

        public void ResetSwing()
        {
            _hitThisSwing.Clear();
        }

        public int EvaluateConeAndSphere(
            GameObject owner,
            TeamFaction ownerFaction,
            float rangeMeters,
            float angleDeg,
            DamagePayload3D payload)
        {
            Vector3 origin = SocketOrigin != null ? SocketOrigin.position : owner.transform.position + Vector3.up * 1.0f;
            Vector3 forward = owner.transform.forward;
            int hitCount = 0;

            Collider[] candidates = Physics.OverlapSphere(origin, rangeMeters, TargetLayers);
            foreach (var col in candidates)
            {
                if (col.gameObject == owner) continue;
                if (_hitThisSwing.Contains(col.gameObject)) continue;

                var target = col.GetComponent<FighterController3D>();
                if (target == null || target.IsKO || target.Faction == ownerFaction) continue;

                Vector3 toTarget = col.transform.position - owner.transform.position;
                toTarget.y = 0f;
                if (toTarget.sqrMagnitude > 0.0001f && angleDeg < 359f)
                {
                    float angle = Vector3.Angle(forward, toTarget.normalized);
                    if (angle > angleDeg * 0.5f) continue;
                }

                _hitThisSwing.Add(col.gameObject);
                DamagePayload3D instancePayload = payload;
                instancePayload.Origin = origin;
                instancePayload.Direction = toTarget.sqrMagnitude > 0.0001f ? toTarget.normalized : forward;
                instancePayload.SourceFaction = ownerFaction;
                instancePayload.SourceObject = owner;

                target.ReceiveDamage(instancePayload);
                hitCount++;
            }

            return hitCount;
        }
    }
}
