# Script Name: pe_table_utils.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Flextable export of the agreement and classification results.
#
# Assumes load_libraries.R has been sourced by the calling script

#' Booktabs flextable with column 1 left and the rest centered.
#'
#' @param df Data frame.
#' @param caption Caption placed below the table.
#' @return flextable object.
pe_flextable <- function(df, caption) {
  flextable::flextable(df) |>
    flextable::theme_booktabs() |>
    flextable::align(j = 1, align = "left", part = "all") |>
    flextable::align(j = seq(2, ncol(df)), align = "center", part = "all") |>
    flextable::add_footer_lines(caption) |>
    flextable::autofit()
}

#' Format agreement rows as estimate (95% CI).
#'
#' @param agreement Tibble from agreement_table().
#' @return Tibble with one formatted column per metric.
format_agreement <- function(agreement) {
  agreement |>
    dplyr::mutate(value = sprintf("%.2f (%.2f, %.2f)", estimate, lower, upper)) |>
    dplyr::select(dplyr::any_of(c("sample", "reference", "comparison")), n_clips, n_patients, metric, value) |>
    tidyr::pivot_wider(names_from = metric, values_from = value)
}
