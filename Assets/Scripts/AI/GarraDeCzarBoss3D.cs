using Teorema3D.Combat;
using Teorema3D.Core;
using UnityEngine;

namespace Teorema3D.AI
{
    /// <summary>
    /// 2-Phase boss controller for Comandante Garra de Czar (Stage 1D — Cais do Teorema).
    /// Escalates speed, attack cadence, and AoE shockwave specials below 50% HP.
    /// </summary>
    [RequireComponent(typeof(FighterController3D))]
    public class GarraDeCzarBoss3D : MonoBehaviour
    {
        public Transform TargetHero;
        public float Phase2HpRatio = 0.5f;
        public bool IsPhase2 { get; private set; }

        private FighterController3D _fighter;
        private float _decisionTimer = 0.8f;

        private void Awake()
        {
            _fighter = GetComponent<FighterController3D>();
        }

        private void Update()
        {
            if (_fighter.IsKO || TargetHero == null) return;

            if (!IsPhase2 && _fighter.CurrentHp / Mathf.Max(1f, _fighter.MaxHp) <= Phase2HpRatio)
            {
                IsPhase2 = true;
                _fighter.RequestSpecial();
                return;
            }

            Vector3 toHero = TargetHero.position - transform.position;
            toHero.y = 0f;
            float dist = toHero.magnitude;

            _decisionTimer -= Time.deltaTime;
            if (dist > 2.8f)
            {
                _fighter.SetMoveInput(toHero.normalized);
            }
            else
            {
                _fighter.SetMoveInput(Vector3.zero);
                if (_decisionTimer <= 0f)
                {
                    if (IsPhase2 && Random.value < 0.35f)
                        _fighter.RequestSpecial();
                    else
                        _fighter.RequestAttack();

                    _decisionTimer = IsPhase2 ? 1.15f : 1.65f;
                }
            }
        }
    }
}
