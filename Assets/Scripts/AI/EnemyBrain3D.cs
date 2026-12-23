using Teorema3D.Combat;
using Teorema3D.Core;
using UnityEngine;

namespace Teorema3D.AI
{
    /// <summary>
    /// 3D tactical ring AI for regular enemies (Escama Dracônica, Kobold, Cão de Guarda, Draconato Elite).
    /// Coordinates attack tokens so enemies circle the hero cleanly instead of dogpiling unfairly.
    /// </summary>
    [RequireComponent(typeof(FighterController3D))]
    public class EnemyBrain3D : MonoBehaviour
    {
        public Transform TargetHero;
        public float PreferredRange = 1.75f;
        public float TelegraphDuration = 0.42f;
        public float AttackCooldown = 1.6f;
        public float RingOrbitAngleDeg = 0f;

        private static int _activeAttackTokens = 0;
        private const int MaxSimultaneousAttackers = 2;

        private FighterController3D _fighter;
        private float _cooldownTimer;
        private float _telegraphTimer;
        private bool _hasToken;

        private void Awake()
        {
            _fighter = GetComponent<FighterController3D>();
            _cooldownTimer = Random.Range(0.4f, 1.2f);
        }

        private void OnDisable()
        {
            ReleaseToken();
        }

        private void Update()
        {
            if (_fighter.IsKO || TargetHero == null)
            {
                ReleaseToken();
                return;
            }

            if (_fighter.State == FighterState3D.Hitstun || _fighter.State == FighterState3D.Knockdown || _fighter.State == FighterState3D.Thrown)
            {
                ReleaseToken();
                return;
            }

            Vector3 toHero = TargetHero.position - transform.position;
            toHero.y = 0f;
            float dist = toHero.magnitude;

            if (_telegraphTimer > 0f)
            {
                _fighter.SetMoveInput(Vector3.zero);
                _telegraphTimer -= Time.deltaTime;
                if (_telegraphTimer <= 0f)
                {
                    _fighter.RequestAttack();
                    _cooldownTimer = AttackCooldown;
                    ReleaseToken();
                }
                return;
            }

            if (_cooldownTimer > 0f) _cooldownTimer -= Time.deltaTime;

            if (dist <= PreferredRange && _cooldownTimer <= 0f && TryAcquireToken())
            {
                _telegraphTimer = TelegraphDuration;
                _fighter.SetMoveInput(Vector3.zero);
                transform.rotation = Quaternion.LookRotation(toHero.normalized, Vector3.up);
                return;
            }

            // Orbit to assigned ring slot around player
            Vector3 desiredOffset = Quaternion.Euler(0f, RingOrbitAngleDeg, 0f) * Vector3.right * (PreferredRange * 1.15f);
            Vector3 desiredPos = TargetHero.position + desiredOffset;
            Vector3 moveDir = desiredPos - transform.position;
            moveDir.y = 0f;
            _fighter.SetMoveInput(moveDir.magnitude > 0.35f ? moveDir.normalized : Vector3.zero);
        }

        private bool TryAcquireToken()
        {
            if (_hasToken) return true;
            if (_activeAttackTokens >= MaxSimultaneousAttackers) return false;
            _activeAttackTokens++;
            _hasToken = true;
            return true;
        }

        private void ReleaseToken()
        {
            if (!_hasToken) return;
            _activeAttackTokens = Mathf.Max(0, _activeAttackTokens - 1);
            _hasToken = false;
        }
    }
}
