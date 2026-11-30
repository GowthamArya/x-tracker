using System.Text.RegularExpressions;
using XTracker.Api.DTOs;

namespace XTracker.Api.Services;

public static class ShortcutRuleEvaluator
{
    public static readonly string[] SupportedSources =
    ["mail", "gmail", "bank", "gpay", "phonepe", "paytm", "sms", "other"];

    public static ShortcutRulesDto CreateDefaults() => new()
    {
        Sources = SupportedSources.ToList(),
        Rules =
        [
            new ShortcutMatchRuleDto { Field = "body", Operator = "not contains", Value = "loan" },
            new ShortcutMatchRuleDto { Field = "body", Operator = "not contains", Value = "offer" }
        ]
    };

    public static bool TryNormalize(ShortcutRulesDto rules, out string? error)
    {
        error = null;
        if (rules.Sources is null || rules.Rules is null)
        {
            error = "Sources and rules must be provided.";
            return false;
        }

        if (rules.Sources.Count > SupportedSources.Length ||
            rules.Sources.Any(source => string.IsNullOrWhiteSpace(source) ||
                !SupportedSources.Contains(source.Trim(), StringComparer.OrdinalIgnoreCase)))
        {
            error = "Select one or more supported sources.";
            return false;
        }

        if (rules.Rules.Count > 50)
        {
            error = "A maximum of 50 match rules is allowed.";
            return false;
        }

        foreach (var rule in rules.Rules)
        {
            if (rule is null || string.IsNullOrWhiteSpace(rule.Field) ||
                string.IsNullOrWhiteSpace(rule.Operator) || string.IsNullOrWhiteSpace(rule.Value))
            {
                error = "Each rule needs a field, operator, and value.";
                return false;
            }

            rule.Field = rule.Field.Trim().ToLowerInvariant();
            rule.Operator = rule.Operator.Trim().ToLowerInvariant();
            rule.Value = rule.Value.Trim();

            if (rule.Field is not ("title" or "body"))
            {
                error = "Rule field must be title or body.";
                return false;
            }

            if (rule.Operator is not ("contains" or "not contains" or "regex"))
            {
                error = "Rule operator must be contains, not contains, or regex.";
                return false;
            }

            if (string.IsNullOrWhiteSpace(rule.Value) || rule.Value.Length > 200)
            {
                error = "Each rule needs a value of 1 to 200 characters.";
                return false;
            }

            if (rule.Operator == "regex")
            {
                try
                {
                    _ = new Regex(rule.Value, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
                        TimeSpan.FromMilliseconds(50));
                }
                catch (ArgumentException)
                {
                    error = "A regex rule is not valid.";
                    return false;
                }
            }
        }

        rules.Sources = rules.Sources
            .Select(source => source.Trim().ToLowerInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        return true;
    }

    public static bool IsAccepted(ShortcutRulesDto rules, string source, string title, string body)
    {
        if (rules.Sources is null || rules.Rules is null)
        {
            return false;
        }

        if (!rules.Sources.Contains(source, StringComparer.OrdinalIgnoreCase))
        {
            return false;
        }

        var positiveRules = new List<bool>();
        foreach (var rule in rules.Rules)
        {
            var value = rule.Field == "title" ? title : body;
            var matches = Matches(rule, value);
            if (rule.Operator == "not contains" && matches)
            {
                return false;
            }

            if (rule.Operator is "contains" or "regex")
            {
                positiveRules.Add(matches);
            }
        }

        // Positive rules are alternatives; exclusion rules must all pass.
        return positiveRules.Count == 0 || positiveRules.Any(matches => matches);
    }

    private static bool Matches(ShortcutMatchRuleDto rule, string value)
    {
        if (rule.Operator == "regex")
        {
            try
            {
                return Regex.IsMatch(value, rule.Value,
                    RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
                    TimeSpan.FromMilliseconds(50));
            }
            catch (RegexMatchTimeoutException)
            {
                return false;
            }
        }

        return value.Contains(rule.Value, StringComparison.OrdinalIgnoreCase);
    }
}
