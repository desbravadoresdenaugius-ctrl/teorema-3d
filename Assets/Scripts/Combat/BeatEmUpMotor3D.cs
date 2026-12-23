using System.Collections.Generic;
using Teorema3D.Core;
using UnityEngine;

namespace Teorema3D.Combat
{
    /// <summary>
    /// True 3D movement and physics motor using CharacterController.
    /// Supports 360-degree movement, jump/gravity, knockback launches, and
    /// The Bouncer-style bowling collision when a thrown enemy slams into others.
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public class BeatEmUpMotor3D : MonoBehaviour
    {
        [Header("Movement & Gravity")]
        public float WalkSpeed = 6.0f;
        public float Gravity = 26.0f;
        public float JumpVelocity = 9.5f;
        public float TurnSpeedDeg = 680f;
        public float KnockbackDrag = 9.0f;

        [Header("Arena Bounds")]
        public bool ClampToArena = true;
        public float MinX = -12f;
        public float MaxX = 102f;
        public float HalfDepthZ = 6.5f;

        [Header("Bowling Throw Collision (The Bouncer)")]
        public bool IsThrownProjectile { get; private set; }
        public float ThrowImpactRadius = 0.85f;
        public float ThrowImpactDamage = 24f;
        private readonly HashSet<GameObject> _throwHitVictims = new HashSet<GameObject>();

        private CharacterController _controller;
        private Vector3 _externalVelocity;
        private float _verticalVelocity;
        private TeamFaction _throwSourceFaction;

        public Vector3 FacingDirection => transform.forward;
        public bool IsGrounded => _controller != null && _controller.isGrounded;

        private void Awake()
        {
            _controller = GetComponent<CharacterController>();
        }

        public void Move360(Vector3 worldPlanarDir, float speedMultiplier, float deltaTime)
        {
            Vector3 planar = new Vector3(worldPlanarDir.x, 0f, worldPlanarDir.z);
            if (planar.sqrMagnitude > 1f) planar.Normalize();

            if (planar.sqrMagnitude > 0.001f)
            {
                Quaternion targetRot = Quaternion.LookRotation(planar, Vector3.up);
                transform.rotation = Quaternion.RotateTowards(transform.rotation, targetRot, TurnSpeedDeg * deltaTime);
            }

            Vector3 velocity = planar * (WalkSpeed * speedMultiplier) + _externalVelocity;
            ApplyVerticalAndMove(velocity, deltaTime);
        }

        public void ApplyIdlePhysics(float deltaTime)
        {
            ApplyVerticalAndMove(_externalVelocity, deltaTime);
        }

        public void Jump(float velocityOverride = -1f)
        {
            if (IsGrounded)
            {
                _verticalVelocity = velocityOverride > 0f ? velocityOverride : JumpVelocity;
            }
        }

        public void ApplyImpulse(Vector3 horizontalDir, float horizontalSpeed, float verticalSpeed)
        {
            Vector3 h = new Vector3(horizontalDir.x, 0f, horizontalDir.z);
            if (h.sqrMagnitude > 0.0001f) h.Normalize();
            _externalVelocity = h * horizontalSpeed;
            if (verticalSpeed > 0f)
            {
                _verticalVelocity = verticalSpeed;
            }
        }

        public void LaunchAsThrown(Vector3 throwDir, float speed, float upwardBoost, TeamFaction sourceFaction, float impactDamage)
        {
            IsThrownProjectile = true;
            _throwSourceFaction = sourceFaction;
            ThrowImpactDamage = impactDamage;
            _throwHitVictims.Clear();
            ApplyImpulse(throwDir, speed, upwardBoost);
        }

        private void ApplyVerticalAndMove(Vector3 planarVelocity, float deltaTime)
        {
            if (_controller == null) return;

            if (_controller.isGrounded && _verticalVelocity < 0f)
            {
                _verticalVelocity = -2f;
                if (IsThrownProjectile && _externalVelocity.magnitude < 3.5f)
                {
                    IsThrownProjectile = false;
                }
            }
            else
            {
                _verticalVelocity -= Gravity * deltaTime;
            }

            Vector3 move = new Vector3(planarVelocity.x, _verticalVelocity, planarVelocity.z) * deltaTime;
            _controller.Move(move);

            // Decay external velocity (knockback / throw)
            _externalVelocity = Vector3.MoveTowards(_externalVelocity, Vector3.zero, KnockbackDrag * deltaTime);

            if (IsThrownProjectile)
            {
                CheckBowlingCollisions();
                if (_externalVelocity.magnitude < 2.2f)
                {
                    IsThrownProjectile = false;
                }
            }

            if (ClampToArena)
            {
                Vector3 pos = transform.position;
                pos.x = Mathf.Clamp(pos.x, MinX, MaxX);
                pos.z = Mathf.Clamp(pos.z, -HalfDepthZ, HalfDepthZ);
                transform.position = pos;
            }
        }

        private void CheckBowlingCollisions()
        {
            Collider[] hits = Physics.OverlapSphere(transform.position + Vector3.up * 0.9f, ThrowImpactRadius);
            foreach (var col in hits)
            {
                if (col.gameObject == gameObject) continue;
                if (_throwHitVictims.Contains(col.gameObject)) continue;

                var victim = col.GetComponent<FighterController3D>();
                if (victim == null || victim.Faction == _throwSourceFaction) continue;

                _throwHitVictims.Add(col.gameObject);
                Vector3 pushDir = (_externalVelocity.sqrMagnitude > 0.01f ? _externalVelocity.normalized : transform.forward);
                victim.ReceiveDamage(new DamagePayload3D
                {
                    Damage = ThrowImpactDamage,
                    Origin = transform.position,
                    Direction = pushDir,
                    KnockbackHorizontal = 7.5f,
                    KnockbackVertical = 3.8f,
                    HitstopSeconds = 0.055f,
                    TriggersKnockdown = true,
                    SourceFaction = _throwSourceFaction,
                    SourceObject = gameObject
                });
            }
        }
    }
}
