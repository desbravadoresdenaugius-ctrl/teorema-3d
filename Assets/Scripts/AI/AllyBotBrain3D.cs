using Teorema3D.Combat;
using UnityEngine;

namespace Teorema3D.AI
{
    /// <summary>
    /// Cooperative ally bot AI so solo players always experience the multi-hero Teorema 3D feel.
    /// </summary>
    [RequireComponent(typeof(FighterController3D))]
    public class AllyBotBrain3D : MonoBehaviour
    {
        public Transform PlayerLeader;
        public float FollowDistance = 2.6f;
        public float AggroRadius = 11f;

        private FighterController3D _fighter;
        private float _attackTimer;

        private void Awake()
        {
            _fighter = GetComponent<FighterController3D>();
        }

        private void Update()
        {
            if (_fighter.IsKO) return;
            _attackTimer -= Time.deltaTime;

            FighterController3D enemy = FindNearestEnemy();
            if (enemy != null)
            {
                Vector3 toEnemy = enemy.transform.position - transform.position;
                toEnemy.y = 0f;
                float d = toEnemy.magnitude;
                if (d > 2.1f)
                {
                    _fighter.SetMoveInput(toEnemy.normalized);
                }
                else
                {
                    _fighter.SetMoveInput(Vector3.zero);
                    if (_attackTimer <= 0f)
                    {
                        if (_fighter.CurrentSpecial >= 50f && Random.value < 0.2f)
                            _fighter.RequestSpecial();
                        else
                            _fighter.RequestAttack();
                        _attackTimer = 0.42f;
                    }
                }
                return;
            }

            if (PlayerLeader != null)
            {
                Vector3 toLeader = PlayerLeader.position - transform.position;
                toLeader.y = 0f;
                _fighter.SetMoveInput(toLeader.magnitude > FollowDistance ? toLeader.normalized : Vector3.zero);
            }
        }

        private FighterController3D FindNearestEnemy()
        {
            FighterController3D best = null;
            float bestDist = AggroRadius;
            foreach (var f in FindObjectsByType<FighterController3D>(FindObjectsSortMode.None))
            {
                if (f.IsKO || f.Faction == _fighter.Faction) continue;
                float d = Vector3.Distance(transform.position, f.transform.position);
                if (d < bestDist)
                {
                    bestDist = d;
                    best = f;
                }
            }
            return best;
        }
    }
}
